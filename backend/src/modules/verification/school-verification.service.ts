import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { createTransport } from "nodemailer";
import { DataSource } from "typeorm";
import { z } from "zod";
import { Account } from "../accounts/business/account.entity";
import { School } from "../accounts/business/catalog.entity";
import { AuthError } from "../auth/business/auth-errors";
import type { AppConfig } from "../../shared/config/env";
import { SchoolEmailChallenge } from "./school-challenge.entity";

export type OtpMailer = { send(email: string, code: string): Promise<void> };
export class SmtpOtpMailer implements OtpMailer {
  constructor(private readonly config: AppConfig) {}
  async send(email: string, code: string) {
    if (!this.config.SMTP_HOST) throw new AuthError(503, "SERVICE_UNAVAILABLE");
    const transport = createTransport({
      host: this.config.SMTP_HOST, port: this.config.SMTP_PORT,
      secure: this.config.SMTP_PORT === 465, requireTLS: this.config.NODE_ENV === "production",
      ...(this.config.SMTP_USER ? { auth: { user: this.config.SMTP_USER, pass: this.config.SMTP_PASSWORD } } : {}),
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
      logger: false, debug: false,
    });
    try {
      const result = await transport.sendMail({ from: this.config.SMTP_FROM, to: email,
        subject: "StudentMart — Mã xác thực email trường",
        text: `Mã xác thực StudentMart: ${code}. Mã có hiệu lực 10 phút. Không chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua email.`,
      });
      if (!result.accepted.length) throw new Error("Email not accepted");
    } catch { throw new AuthError(503, "SERVICE_UNAVAILABLE"); }
    finally { transport.close(); }
  }
}

export class SchoolVerificationService {
  private readonly domains: Record<string, string[]>;
  constructor(private readonly source: DataSource, private readonly config: AppConfig, private readonly mailer: OtpMailer) {
    this.domains = z.record(z.string(), z.array(z.string().regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*\.[a-z]{2,}$/))).parse(JSON.parse(config.SCHOOL_EMAIL_DOMAINS));
  }
  private digest(accountId: string, email: string, code: string) {
    if (!this.config.AUTH_RATE_LIMIT_SECRET) throw new AuthError(503, "SERVICE_UNAVAILABLE");
    return createHmac("sha256", this.config.AUTH_RATE_LIMIT_SECRET).update(`${accountId}:${email}:${code}`).digest("hex");
  }
  async schools() {
    const rows = await this.source.getRepository(School).find({ order: { name: "ASC" } });
    return { items: rows.filter(s => this.domains[s.code]?.length).map(s => ({ id: s.id, name: s.name, domains: this.domains[s.code] })) };
  }
  async request(accountId: string, schoolId: string, email: string) {
    const school = await this.source.getRepository(School).findOneBy({ id: schoolId });
    if (!school || !this.domains[school.code]?.includes(email.split("@")[1])) throw new AuthError(400, "VALIDATION_ERROR");
    return this.source.transaction(async m => {
      const account = await m.getRepository(Account).createQueryBuilder("account").addSelect("account.loginDisabledAt")
        .where("account.id = :accountId", { accountId }).setLock("pessimistic_write").getOne();
      if (!account || account.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
      const repo = m.getRepository(SchoolEmailChallenge);
      const prior = await repo.findOneBy({ accountId });
      const now = new Date();
      if (prior && now.getTime() - prior.lastSentAt.getTime() < 60000) throw new AuthError(429, "RATE_LIMITED", 60);
      const sameWindow = prior && now.getTime() - prior.windowStartedAt.getTime() < 3600000;
      if (sameWindow && prior.sendCount >= 5) throw new AuthError(429, "RATE_LIMITED", 3600);
      const code = String(randomInt(0, 1000000)).padStart(6, "0");
      const expiresAt = new Date(now.getTime() + 600000);
      await repo.save({ accountId, schoolId, email, codeHash: this.digest(accountId, email, code), attempts: 0,
        expiresAt, lastSentAt: now, windowStartedAt: sameWindow ? prior.windowStartedAt : now,
        sendCount: sameWindow ? prior.sendCount + 1 : 1, consumedAt: null });
      // Send while the account lock is held: concurrent requests cannot bypass cooldown.
      // A mail failure rolls back the new challenge, leaving any prior code intact.
      try { await this.mailer.send(email, code); }
      catch { throw new AuthError(503, "SERVICE_UNAVAILABLE"); }
      return { expiresAt: expiresAt.toISOString(), retryAfter: 60 };
    });
  }
  async confirm(accountId: string, code: string) {
    let outcome: "ok" | "invalid" | "duplicate";
    try {
      outcome = await this.source.transaction(async m => {
        const account = await m.getRepository(Account).createQueryBuilder("account").addSelect("account.loginDisabledAt")
          .where("account.id = :accountId", { accountId }).setLock("pessimistic_write").getOne();
        if (!account || account.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
        const repo = m.getRepository(SchoolEmailChallenge);
        const challenge = await repo.createQueryBuilder("challenge").addSelect("challenge.codeHash").where('challenge."accountId" = :accountId', { accountId }).getOne();
        if (!challenge || challenge.consumedAt || challenge.expiresAt.getTime() <= Date.now() || challenge.attempts >= 5) return "invalid";
        const matches = timingSafeEqual(Buffer.from(challenge.codeHash, "hex"), Buffer.from(this.digest(accountId, challenge.email, code), "hex"));
        if (!matches) {
          await repo.update(accountId, { attempts: challenge.attempts + 1 });
          return "invalid";
        }
        const duplicate = await m.getRepository(Account).createQueryBuilder("a").where('a."verified_school_email" = :email AND a.id <> :accountId', { email: challenge.email, accountId }).getExists();
        if (duplicate) return "duplicate";
        const now = new Date();
        await m.getRepository(Account).update(accountId, { verifiedSchoolId: challenge.schoolId, verifiedSchoolEmail: challenge.email, schoolVerifiedAt: now });
        await repo.update(accountId, { consumedAt: now });
        return "ok";
      });
    } catch (error) {
      if ((error as { driverError?: { code?: string } }).driverError?.code === "23505") throw new AuthError(409, "EMAIL_ALREADY_VERIFIED");
      throw error;
    }
    if (outcome === "invalid") throw new AuthError(400, "INVALID_OTP");
    if (outcome === "duplicate") throw new AuthError(409, "EMAIL_ALREADY_VERIFIED");
    return { ok: true };
  }
}
