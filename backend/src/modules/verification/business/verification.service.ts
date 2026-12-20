import { randomUUID } from "node:crypto";
import { DataSource, EntityManager, In, QueryFailedError } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { verificationDto } from "../../accounts/business/account-projection";
import { AuthError } from "../../auth/business/auth-errors";
import { recordNotification, sendExpoPush } from "../../notifications/business/notification-publisher";
import type { EmailSender } from "./email-sender";
import { candidateSchoolDomains, expired, generateOtp, maskedEmail, OTP, OtpMac } from "./otp";
import { enforceSendLimits } from "./rate-limit";
import { SchoolEmailDomain, SchoolEmailOtp, SchoolEmailVerification, VERIFIED_EMAIL_INDEX } from "./school-email.entity";

function challengeDto(otp: SchoolEmailOtp) {
  return {
    id: otp.id,
    maskedEmail: maskedEmail(otp.email),
    expiresAt: otp.expiresAt.toISOString(),
    resendAvailableAt: new Date(otp.createdAt.getTime() + OTP.cooldownMs).toISOString(),
    attemptsRemaining: OTP.maxAttempts - otp.attempts,
  };
}

async function lockActor(manager: EntityManager, accountId: string) {
  const actor = await manager.createQueryBuilder(Account, "a").select("a.id").addSelect("a.loginDisabledAt")
    .where("a.id = :accountId", { accountId }).setLock("pessimistic_write").getOne();
  if (!actor) throw new AuthError(401, "UNAUTHENTICATED");
  if (actor.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
}

async function databaseTime(manager: EntityManager): Promise<Date> {
  const [row] = await manager.query("SELECT clock_timestamp() AS current_time_value");
  return row.current_time_value;
}

export class VerificationService {
  private readonly mac: OtpMac;

  constructor(private readonly source: DataSource, private readonly sender: EmailSender, secret: string) {
    this.mac = new OtpMac(secret);
  }

  async status(accountId: string) {
    const record = await this.source.createQueryBuilder(SchoolEmailVerification, "v")
      .leftJoinAndSelect("v.school", "school")
      .leftJoinAndMapOne("v.pending", SchoolEmailOtp, "otp",
        `otp.accountId = v.accountId AND otp.emailVersion = v.emailVersion AND otp.email = v.email
         AND otp.status = 'PENDING' AND otp.expiresAt > clock_timestamp()`)
      .where("v.accountId = :accountId", { accountId }).getOne() as (SchoolEmailVerification & { pending?: SchoolEmailOtp }) | null;
    return { ...verificationDto(record), pendingChallenge: record?.pending ? challengeDto(record.pending) : null };
  }

  async challenge(accountId: string, email: string) {
    const { otp, code } = await this.source.transaction(async manager => {
      await lockActor(manager, accountId);
      const candidates = candidateSchoolDomains(email);
      const domainMatch = candidates.length
        ? await manager.createQueryBuilder(SchoolEmailDomain, "d")
            .where("d.domain IN (:...domains)", { domains: candidates })
            .andWhere("d.active = true")
            .getOne()
        : null;
      if (!domainMatch) {
        throw new AuthError(400, "UNSUPPORTED_SCHOOL_DOMAIN");
      }
      const record = await manager.findOneBy(SchoolEmailVerification, { accountId });
      if (record?.verifiedAt && record.email === email) throw new AuthError(409, "ALREADY_VERIFIED");

      await manager.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`school-otp:${email}`]);
      const createdAt = await databaseTime(manager);
      await enforceSendLimits(manager, accountId, email, createdAt);
      await manager.update(SchoolEmailOtp, { accountId, status: In(["SENDING", "PENDING"]) }, { status: "SUPERSEDED" });
      let emailVersion = record?.emailVersion ?? 0;
      if (record?.email !== email) {
        emailVersion++;
        await manager.save(SchoolEmailVerification, { accountId, email, emailVersion, verifiedAt: null, schoolId: null });
      }

      const id = randomUUID();
      const code = generateOtp();
      const otp = manager.create(SchoolEmailOtp, {
        id, accountId, email, emailVersion, status: "SENDING", attempts: 0,
        codeHash: this.mac.hash(id, code), createdAt,
        expiresAt: new Date(createdAt.getTime() + OTP.lifetimeMinutes * 60_000),
      });
      await manager.insert(SchoolEmailOtp, otp);
      return { otp, code };
    });

    try {
      await this.sender.sendSchoolOtp(email, code, OTP.lifetimeMinutes);
    } catch {
      await this.finishDelivery(otp, false);
      throw new AuthError(503, "EMAIL_DELIVERY_FAILED");
    }
    if (!await this.finishDelivery(otp, true)) throw new AuthError(410, "OTP_EXPIRED");
    return challengeDto(otp);
  }

  private finishDelivery({ id, accountId }: SchoolEmailOtp, accepted: boolean) {
    return this.source.transaction(async manager => {
      const update = manager.createQueryBuilder().update(SchoolEmailOtp)
        .where({ id, accountId, status: "SENDING" });
      if (accepted) {
        update.set({ status: "PENDING", sentAt: () => "clock_timestamp()" })
          .andWhere(`"createdAt" > clock_timestamp() - :timeout * interval '1 millisecond'`, { timeout: OTP.sendingTimeoutMs })
          .andWhere('"expiresAt" > clock_timestamp()');
      } else {
        update.set({ status: "FAILED" });
      }
      return (await update.execute()).affected === 1;
    });
  }

  async verify(accountId: string, id: string, code: string) {
    try {
      const result = await this.source.transaction(async manager => {
        await lockActor(manager, accountId);
        const otp = await manager.createQueryBuilder(SchoolEmailOtp, "otp").addSelect("otp.codeHash")
          .where({ id, accountId }).setLock("pessimistic_write").getOne();
        if (!otp) throw new AuthError(404, "NOT_FOUND");
        const now = await databaseTime(manager);
        const record = await manager.findOneBy(SchoolEmailVerification, { accountId });
        if (otp.status !== "PENDING" || expired(now, otp.expiresAt) || otp.attempts >= OTP.maxAttempts ||
          record?.email !== otp.email || record.emailVersion !== otp.emailVersion) {
          throw new AuthError(410, "OTP_EXPIRED");
        }

        const candidates = candidateSchoolDomains(otp.email);
        const matches = candidates.length
          ? await manager.createQueryBuilder(SchoolEmailDomain, "d").innerJoinAndSelect("d.school", "school")
              .where("d.domain IN (:...domains)", { domains: candidates })
              .setLock("pessimistic_read", undefined, ["d"]).getMany()
          : [];
        const domain = candidates
          .map(candidate => matches.find(m => m.domain === candidate))
          .find((m): m is SchoolEmailDomain => !!m);
        if (!domain?.active) throw new AuthError(400, "UNSUPPORTED_SCHOOL_DOMAIN");

        if (!this.mac.matches(id, code, otp.codeHash)) {
          const attempts = otp.attempts + 1;
          await manager.update(SchoolEmailOtp, id, {
            attempts, status: attempts >= OTP.maxAttempts ? "LOCKED" : "PENDING",
          });
          // Throwing inside this transaction would roll back the failed attempt.
          return { kind: "INVALID_OTP" } as const;
        }
        await manager.update(SchoolEmailOtp, id, { status: "CONSUMED" });
        await manager.update(SchoolEmailVerification, { accountId }, { verifiedAt: now, schoolId: domain.schoolId });
        await recordNotification(manager, {
          recipientId: accountId,
          type: "SCHOOL_VERIFIED",
          category: "ACCOUNT",
          title: "Xác thực email trường thành công",
          body: `Tài khoản đã được xác thực thuộc ${domain.school.name}.`,
        });
        return { kind: "SUCCESS", schoolName: domain.school.name, value: verificationDto({ verifiedAt: now, school: domain.school }) } as const;
      });
      if (result.kind === "INVALID_OTP") throw new AuthError(400, "OTP_INVALID");
      void sendExpoPush(this.source, accountId, {
        title: "Xác thực email trường thành công",
        body: `Tài khoản đã được xác thực thuộc ${result.schoolName}.`,
        data: { category: "ACCOUNT", type: "SCHOOL_VERIFIED" },
      });
      return result.value;
    } catch (error) {
      if (!(error instanceof QueryFailedError) || error.driverError.code !== "23505" ||
        error.driverError.constraint !== VERIFIED_EMAIL_INDEX) throw error;
      await this.source.manager.update(SchoolEmailOtp, { id, accountId, status: "PENDING" }, { status: "CONSUMED" });
      throw new AuthError(409, "SCHOOL_EMAIL_IN_USE");
    }
  }
}
