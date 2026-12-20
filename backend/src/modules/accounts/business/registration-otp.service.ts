import { randomBytes, randomUUID, scrypt } from "node:crypto";
import { DataSource, QueryFailedError } from "typeorm";
import { z } from "zod";
import { AuthError } from "../../auth/business/auth-errors";
import { recordNotification } from "../../notifications/business/notification-publisher";
import type { EmailSender } from "../../verification/business/email-sender";
import { candidateSchoolDomains, expired, generateOtp, maskedEmail, OTP, OtpMac } from "../../verification/business/otp";
import { SchoolEmailDomain, SchoolEmailVerification } from "../../verification/business/school-email.entity";
import { Account, AccountRole } from "./account.entity";
import type { PublicAccount } from "./accounts.service";
import { EmailAlreadyExistsError } from "./registration-errors";
import { RegistrationOtpChallenge } from "./registration-otp.entity";

const deriveKey = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });

const lengthBetween = (minimum: number, maximum: number) => (value: string) => {
  const length = Array.from(value).length;
  return length >= minimum && length <= maximum;
};

const requestChallengeSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().refine(lengthBetween(1, 254)),
  password: z.string().refine(lengthBetween(8, 128)),
  displayName: z.string().trim().refine(lengthBetween(1, 100)),
});

const verifyChallengeSchema = z.strictObject({
  challengeId: z.string().uuid(),
  code: z.string().trim().regex(/^\d{6}$/),
});

export type VerifiedRegistrationAccount = PublicAccount & {
  verifiedSchool: { id: string; name: string } | null;
  verifiedAt: Date | null;
};
export type RegistrationChallengeDto = {
  id: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
};

export class RegistrationOtpService {
  private readonly mac: OtpMac;

  constructor(
    private readonly source: DataSource,
    private readonly sender: EmailSender,
    secret: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.mac = new OtpMac(secret);
  }

  async requestChallenge(input: unknown): Promise<{ challenge: RegistrationChallengeDto }> {
    const { email, password, displayName } = requestChallengeSchema.parse(input);
    const current = this.now();

    const existingAccount = await this.source.getRepository(Account).findOne({
      where: { email },
      select: { id: true },
    });
    if (existingAccount) throw new EmailAlreadyExistsError();

    const recent = await this.source.getRepository(RegistrationOtpChallenge).findOne({
      where: { email },
      order: { createdAt: "DESC" },
    });
    if (recent && ["SENDING", "SENT"].includes(recent.status) && recent.resendAvailableAt.getTime() > current.getTime()) {
      const retryAfter = Math.max(1, Math.ceil((recent.resendAvailableAt.getTime() - current.getTime()) / 1000));
      throw new AuthError(429, "RATE_LIMITED", retryAfter);
    }

    const salt = randomBytes(16).toString("hex");
    const key = await deriveKey(password, salt);
    const passwordHash = `scrypt$16384$8$1$${salt}$${key.toString("hex")}`;
    const challengeId = randomUUID();
    const code = generateOtp();
    const codeHash = this.mac.hash(challengeId, code);
    const expiresAt = new Date(current.getTime() + OTP.lifetimeMinutes * 60_000);
    const resendAvailableAt = new Date(current.getTime() + OTP.cooldownMs);

    await this.source.transaction(async manager => {
      const repo = manager.getRepository(RegistrationOtpChallenge);
      await repo
        .createQueryBuilder()
        .update(RegistrationOtpChallenge)
        .set({ status: "SUPERSEDED" })
        .where("email = :email AND status IN (:...statuses)", {
          email,
          statuses: ["SENDING", "SENT"],
        })
        .execute();

      const row = repo.create({
        id: challengeId,
        email,
        displayName,
        passwordHash,
        codeHash,
        status: "SENDING",
        attempts: 0,
        expiresAt,
        resendAvailableAt,
      });
      await repo.save(row);
    });

    try {
      if (this.sender.sendRegistrationOtp) {
        await this.sender.sendRegistrationOtp(email, code, OTP.lifetimeMinutes);
      } else {
        await this.sender.sendSchoolOtp(email, code, OTP.lifetimeMinutes);
      }
    } catch {
      await this.source
        .getRepository(RegistrationOtpChallenge)
        .update({ id: challengeId }, { status: "SEND_FAILED" });
      throw new AuthError(503, "EMAIL_DELIVERY_FAILED");
    }

    await this.source
      .getRepository(RegistrationOtpChallenge)
      .update({ id: challengeId }, { status: "SENT" });

    return {
      challenge: {
        id: challengeId,
        maskedEmail: maskedEmail(email),
        expiresAt: expiresAt.toISOString(),
        resendAvailableAt: resendAvailableAt.toISOString(),
      },
    };
  }

  async verifyChallenge(input: unknown): Promise<VerifiedRegistrationAccount> {
    const { challengeId, code } = verifyChallengeSchema.parse(input);
    const current = this.now();

    return this.source.transaction(async manager => {
      const repo = manager.getRepository(RegistrationOtpChallenge);
      const challenge = await repo
        .createQueryBuilder("c")
        .addSelect("c.passwordHash")
        .addSelect("c.codeHash")
        .where("c.id = :id", { id: challengeId })
        .setLock("pessimistic_write")
        .getOne();

      if (!challenge) throw new AuthError(404, "NOT_FOUND");
      if (challenge.status !== "SENT") {
        throw new AuthError(400, "OTP_EXPIRED");
      }
      if (expired(current, challenge.expiresAt)) {
        challenge.status = "EXPIRED";
        await repo.save(challenge);
        throw new AuthError(400, "OTP_EXPIRED");
      }

      if (!this.mac.matches(challenge.id, code, challenge.codeHash)) {
        challenge.attempts += 1;
        if (challenge.attempts >= OTP.maxAttempts) {
          challenge.status = "LOCKED";
        }
        await repo.save(challenge);
        throw new AuthError(400, challenge.status === "LOCKED" ? "OTP_EXPIRED" : "OTP_INVALID");
      }

      // Check if the verified registration email belongs to a supported university domain.
      const domainCandidates = candidateSchoolDomains(challenge.email);
      let matchedDomain: SchoolEmailDomain | null = null;
      if (domainCandidates.length > 0) {
        const matches = await manager
          .createQueryBuilder(SchoolEmailDomain, "d")
          .innerJoinAndSelect("d.school", "school")
          .where("d.domain IN (:...domains)", { domains: domainCandidates })
          .andWhere("d.active = true")
          .getMany();
        matchedDomain =
          domainCandidates
            .map(candidate => matches.find(m => m.domain === candidate))
            .find((m): m is SchoolEmailDomain => !!m) ?? null;
      }

      // Ensure the school email is not already claimed as a verified school email on another account.
      let canAutoVerifySchool = false;
      if (matchedDomain) {
        const alreadyClaimed = await manager
          .createQueryBuilder(SchoolEmailVerification, "v")
          .where("v.email = :email", { email: challenge.email })
          .andWhere("v.verifiedAt IS NOT NULL")
          .getExists();
        canAutoVerifySchool = !alreadyClaimed;
      }

      const accountRepo = manager.getRepository(Account);
      const account = accountRepo.create({
        email: challenge.email,
        displayName: challenge.displayName,
        role: AccountRole.MEMBER,
        passwordHash: challenge.passwordHash,
        declaredSchoolId: canAutoVerifySchool && matchedDomain ? matchedDomain.schoolId : null,
      });

      let saved: Account;
      try {
        saved = await accountRepo.save(account);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          error.driverError.code === "23505" &&
          error.driverError.constraint === "UQ_cc1420f32afa2392dfdb5003647"
        ) {
          throw new EmailAlreadyExistsError();
        }
        throw error;
      }

      let verifiedSchool: { id: string; name: string } | null = null;
      let verifiedAt: Date | null = null;
      if (canAutoVerifySchool && matchedDomain) {
        await manager.save(SchoolEmailVerification, {
          accountId: saved.id,
          email: challenge.email,
          emailVersion: 1,
          schoolId: matchedDomain.schoolId,
          verifiedAt: current,
        });
        await recordNotification(manager, {
          recipientId: saved.id,
          type: "SCHOOL_VERIFIED",
          category: "ACCOUNT",
          title: "Xác thực email trường thành công",
          body: `Tài khoản đã được xác thực tự động thuộc ${matchedDomain.school.name}.`,
        });
        verifiedSchool = { id: matchedDomain.school.id, name: matchedDomain.school.name };
        verifiedAt = current;
      }

      challenge.status = "VERIFIED";
      await repo.save(challenge);

      return {
        id: saved.id,
        email: saved.email,
        displayName: saved.displayName,
        role: saved.role,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
        verifiedSchool,
        verifiedAt,
      };
    });
  }
}
