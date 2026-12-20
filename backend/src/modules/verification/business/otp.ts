import { createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";

export const OTP = {
  digits: 6,
  lifetimeMinutes: 10,
  maxAttempts: 5,
  cooldownMs: 60_000,
  sendingTimeoutMs: 120_000,
  hourlyLimit: 5,
  windowMs: 3_600_000,
} as const;

export function schoolDomain(email: string) {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

const PUBLIC_SUFFIXES = new Set([
  "edu.vn",
  "ac.vn",
  "gov.vn",
  "org.vn",
  "com.vn",
  "net.vn",
  "vn",
  "edu",
  "com",
  "org",
  "net",
]);

/** Returns exact domain first, then parent domains (e.g. ["student.hcmut.edu.vn", "hcmut.edu.vn"]). */
export function candidateSchoolDomains(email: string): string[] {
  const full = schoolDomain(email);
  if (!full || !full.includes(".")) return [];
  const parts = full.split(".");
  const candidates: string[] = [];
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join(".");
    if (PUBLIC_SUFFIXES.has(candidate)) break;
    candidates.push(candidate);
  }
  return candidates;
}

export function maskedEmail(email: string) {
  const [local, domain] = email.split("@");
  return `${local.length > 1 ? local[0] : ""}***@${domain}`;
}

export function generateOtp() {
  return randomInt(0, 10 ** OTP.digits).toString().padStart(OTP.digits, "0");
}

export function expired(now: Date, expiresAt: Date) {
  return now.getTime() >= expiresAt.getTime();
}

export class OtpMac {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = Buffer.from(hkdfSync("sha256", secret, "", "studentmart/school-otp/v1", 32));
  }

  hash(id: string, code: string) {
    return createHmac("sha256", this.key).update(`${id}:${code}`).digest("hex");
  }

  matches(id: string, code: string, stored: string) {
    const digest = Buffer.from(this.hash(id, code), "hex");
    const expected = Buffer.from(stored, "hex");
    return digest.length === expected.length && timingSafeEqual(digest, expected);
  }
}
