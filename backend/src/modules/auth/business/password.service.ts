import { randomUUID } from "node:crypto";
import { DataSource, IsNull, Not } from "typeorm";
import { z } from "zod";
import { Account } from "../../accounts/business/account.entity";
import { recordNotification } from "../../notifications/business/notification-publisher";
import type { EmailSender } from "../../verification/business/email-sender";
import { expired, generateOtp, maskedEmail, OTP, OtpMac } from "../../verification/business/otp";
import { AuthError } from "./auth-errors";
import { AuthSession } from "./auth-session.entity";
import { hashPassword, verifyPassword } from "./password";
import { PasswordResetOtpChallenge } from "./password-reset-otp.entity";
import type { SessionActor } from "./session-actor";

const passwordLength = (value: string) => {
  const len = Array.from(value).length;
  return len >= 8 && len <= 128;
};

const requestResetSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
});

const confirmResetSchema = z.strictObject({
  challengeId: z.string().uuid(),
  code: z.string().trim().regex(/^\d{6}$/),
  newPassword: z.string().refine(passwordLength),
});

const changePasswordSchema = z.strictObject({
  currentPassword: z.string().refine(passwordLength),
  newPassword: z.string().refine(passwordLength),
});

export type PasswordResetChallengeDto = {
  id: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
};

export class PasswordService {
  private readonly mac: OtpMac;

  constructor(
    private readonly source: DataSource,
    private readonly sender: EmailSender,
    secret: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.mac = new OtpMac(secret);
  }

  async requestResetChallenge(input: unknown): Promise<{ challenge: PasswordResetChallengeDto }> {
    const { email } = requestResetSchema.parse(input);
    const current = this.now();

    const account = await this.source
      .getRepository(Account)
      .createQueryBuilder("account")
      .addSelect("account.loginDisabledAt")
      .where("account.email = :email", { email })
      .getOne();

    if (!account) throw new AuthError(404, "NOT_FOUND");
    if (account.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");

    const recent = await this.source.getRepository(PasswordResetOtpChallenge).findOne({
      where: { accountId: account.id },
      order: { createdAt: "DESC" },
    });
    if (
      recent &&
      ["SENDING", "SENT"].includes(recent.status) &&
      recent.resendAvailableAt.getTime() > current.getTime()
    ) {
      const retryAfter = Math.max(
        1,
        Math.ceil((recent.resendAvailableAt.getTime() - current.getTime()) / 1000),
      );
      throw new AuthError(429, "RATE_LIMITED", retryAfter);
    }

    const challengeId = randomUUID();
    const code = generateOtp();
    const codeHash = this.mac.hash(challengeId, code);
    const expiresAt = new Date(current.getTime() + OTP.lifetimeMinutes * 60_000);
    const resendAvailableAt = new Date(current.getTime() + OTP.cooldownMs);

    await this.source.transaction(async manager => {
      const repo = manager.getRepository(PasswordResetOtpChallenge);
      await repo
        .createQueryBuilder()
        .update(PasswordResetOtpChallenge)
        .set({ status: "SUPERSEDED" })
        .where("accountId = :accountId AND status IN (:...statuses)", {
          accountId: account.id,
          statuses: ["SENDING", "SENT"],
        })
        .execute();

      await repo.save(
        repo.create({
          id: challengeId,
          accountId: account.id,
          email: account.email,
          codeHash,
          status: "SENDING",
          attempts: 0,
          expiresAt,
          resendAvailableAt,
        }),
      );
    });

    try {
      if (this.sender.sendPasswordResetOtp) {
        await this.sender.sendPasswordResetOtp(account.email, code, OTP.lifetimeMinutes);
      } else {
        await this.sender.sendSchoolOtp(account.email, code, OTP.lifetimeMinutes);
      }
    } catch {
      await this.source
        .getRepository(PasswordResetOtpChallenge)
        .update({ id: challengeId }, { status: "SEND_FAILED" });
      throw new AuthError(503, "EMAIL_DELIVERY_FAILED");
    }

    await this.source
      .getRepository(PasswordResetOtpChallenge)
      .update({ id: challengeId }, { status: "SENT" });

    return {
      challenge: {
        id: challengeId,
        maskedEmail: maskedEmail(account.email),
        expiresAt: expiresAt.toISOString(),
        resendAvailableAt: resendAvailableAt.toISOString(),
      },
    };
  }

  async confirmReset(input: unknown): Promise<{ ok: true }> {
    const { challengeId, code, newPassword } = confirmResetSchema.parse(input);
    const current = this.now();
    const newHash = await hashPassword(newPassword);

    await this.source.transaction(async manager => {
      const repo = manager.getRepository(PasswordResetOtpChallenge);
      const challenge = await repo
        .createQueryBuilder("c")
        .where("c.id = :id", { id: challengeId })
        .setLock("pessimistic_write")
        .getOne();

      if (!challenge || challenge.status !== "SENT") {
        throw new AuthError(400, "OTP_EXPIRED");
      }
      if (expired(challenge.expiresAt, current)) {
        await repo.update({ id: challenge.id }, { status: "EXPIRED" });
        throw new AuthError(400, "OTP_EXPIRED");
      }
      if (challenge.attempts >= OTP.maxAttempts) {
        await repo.update({ id: challenge.id }, { status: "EXPIRED" });
        throw new AuthError(400, "OTP_EXPIRED");
      }
      if (!this.mac.matches(challenge.id, code, challenge.codeHash)) {
        const nextAttempts = challenge.attempts + 1;
        await repo.update(
          { id: challenge.id },
          {
            attempts: nextAttempts,
            ...(nextAttempts >= OTP.maxAttempts ? { status: "EXPIRED" } : {}),
          },
        );
        throw new AuthError(400, nextAttempts >= OTP.maxAttempts ? "OTP_EXPIRED" : "OTP_INVALID");
      }

      const account = await manager
        .getRepository(Account)
        .createQueryBuilder("account")
        .addSelect("account.loginDisabledAt")
        .where("account.id = :id", { id: challenge.accountId })
        .getOne();
      if (!account) throw new AuthError(404, "NOT_FOUND");
      if (account.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");

      await manager.getRepository(Account).update({ id: account.id }, { passwordHash: newHash });
      await repo.update({ id: challenge.id }, { status: "VERIFIED" });
      await manager
        .getRepository(AuthSession)
        .update({ accountId: account.id, revokedAt: IsNull() }, { revokedAt: current });

      await recordNotification(manager, {
        recipientId: account.id,
        type: "PASSWORD_CHANGED",
        category: "ACCOUNT",
        title: "Mật khẩu đã được đặt lại",
        body: "Mật khẩu tài khoản StudentMart của bạn vừa được đặt lại thành công.",
      });
    });

    return { ok: true };
  }

  async changePassword(actor: SessionActor, input: unknown): Promise<{ ok: true }> {
    const { currentPassword, newPassword } = changePasswordSchema.parse(input);
    if (currentPassword === newPassword) {
      throw new AuthError(400, "PASSWORD_UNCHANGED");
    }

    const found = await this.source
      .getRepository(Account)
      .createQueryBuilder("account")
      .addSelect("account.passwordHash")
      .where("account.id = :id", { id: actor.account.id })
      .getOne();

    const valid = await verifyPassword(currentPassword, found?.passwordHash);
    if (!found || !valid) {
      throw new AuthError(400, "INVALID_CREDENTIALS");
    }

    const newHash = await hashPassword(newPassword);
    const current = this.now();

    await this.source.transaction(async manager => {
      await manager.getRepository(Account).update({ id: found.id }, { passwordHash: newHash });
      await manager
        .getRepository(AuthSession)
        .update(
          { accountId: found.id, id: Not(actor.sessionId), revokedAt: IsNull() },
          { revokedAt: current },
        );
      await recordNotification(manager, {
        recipientId: found.id,
        type: "PASSWORD_CHANGED",
        category: "ACCOUNT",
        title: "Mật khẩu đã được thay đổi",
        body: "Bạn vừa cập nhật mật khẩu tài khoản StudentMart.",
      });
    });

    return { ok: true };
  }
}
