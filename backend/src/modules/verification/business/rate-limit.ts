import { MoreThan, type EntityManager } from "typeorm";
import { AuthError } from "../../auth/business/auth-errors";
import { OTP } from "./otp";
import { SchoolEmailOtp } from "./school-email.entity";

export async function enforceSendLimits(manager: EntityManager, accountId: string, email: string, now: Date) {
  const since = new Date(now.getTime() - OTP.windowMs);
  const recent = await manager.find(SchoolEmailOtp, {
    select: { accountId: true, email: true, createdAt: true, status: true },
    where: [{ accountId, createdAt: MoreThan(since) }, { email, createdAt: MoreThan(since) }],
    order: { createdAt: "DESC" },
  });
  const account = recent.filter(row => row.accountId === accountId);
  const address = recent.filter(row => row.email === email);
  const latest = account.find(row => row.status !== "FAILED" &&
    (row.status !== "SENDING" || row.createdAt.getTime() + OTP.sendingTimeoutMs > now.getTime()));
  const available = Math.max(
    latest ? latest.createdAt.getTime() + OTP.cooldownMs : 0,
    quotaAvailableAt(account),
    quotaAvailableAt(address),
  );
  if (available > now.getTime()) {
    throw new AuthError(429, "RATE_LIMITED", Math.ceil((available - now.getTime()) / 1000));
  }
}

function quotaAvailableAt(rows: SchoolEmailOtp[]) {
  const threshold = rows[OTP.hourlyLimit - 1];
  return threshold ? threshold.createdAt.getTime() + OTP.windowMs : 0;
}
