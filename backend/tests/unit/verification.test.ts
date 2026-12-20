import { createHmac, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { loadConfig } from "../../src/shared/config/env";
import { candidateSchoolDomains, expired, generateOtp, maskedEmail, OTP, OtpMac, schoolDomain } from "../../src/modules/verification/business/otp";
import { schoolOtpMessage, SmtpEmailSender } from "../../src/modules/verification/data/smtp-email-sender";
import { challengeSchema, verifySchema } from "../../src/modules/verification/presentation/verification-validation";
import { VerificationModule } from "../../src/modules/verification/verification.module";

it("normalizes validated email and compares the whole domain", () => {
  const domain = "example.edu.vn";
  const { email } = challengeSchema.parse({ email: `  User@${domain} `.toUpperCase() });
  expect(email === `user@${domain}`).toBe(true);
  expect(schoolDomain(email)).toBe(domain);
  for (const other of [`sub.${domain}`, `${domain}.invalid`, `fake${domain}`]) {
    expect(schoolDomain(`a@${other}`) === domain).toBe(false);
  }
  for (const invalid of ["missing", `x@@${domain}`, `${"a".repeat(250)}@${domain}`]) {
    expect(challengeSchema.safeParse({ email: invalid }).success).toBe(false);
  }
  for (const name of ["accountId", "schoolId", "verifiedAt"]) {
    expect(challengeSchema.safeParse({ email, [name]: randomUUID() }).success).toBe(false);
  }
});

it("masks one, two and many local characters", () => {
  for (const local of ["a", "ab", "abcdef"]) {
    const masked = maskedEmail(`${local}@example.org`);
    expect(masked === (local.length === 1 ? "***@example.org" : "a***@example.org")).toBe(true);
  }
});

it("validates a strict string code including leading zero and normalizes the UUID", () => {
  const id = randomUUID();
  const code = "0" + generateOtp().slice(1);
  const valid = { challengeId: id.toUpperCase(), code };
  const parsed = verifySchema.safeParse(valid);
  expect(parsed.success && parsed.data.challengeId === id && parsed.data.code === code).toBe(true);
  for (const value of [code.slice(1), code + "0", "x" + code.slice(1), Number(code)]) {
    expect(verifySchema.safeParse({ ...valid, code: value }).success).toBe(false);
  }
  for (const key of ["accountId", "schoolId", "verifiedAt"]) {
    expect(verifySchema.safeParse({ ...valid, [key]: id }).success).toBe(false);
  }
  expect(verifySchema.safeParse({ ...valid, challengeId: "invalid" }).success).toBe(false);
});

it("binds a generated code to the challenge and the HKDF context", () => {
  const secret = randomBytes(32).toString("hex");
  const id = randomUUID();
  const code = generateOtp();
  const mac = new OtpMac(secret);
  const key = hkdfSync("sha256", secret, "", "studentmart/school-otp/v1", 32);
  const expected = createHmac("sha256", Buffer.from(key)).update(id + ":" + code).digest("hex");
  expect(/^\d{6}$/.test(code) && mac.hash(id, code) === expected).toBe(true);
  expect(mac.matches(id, code, expected)).toBe(true);
  expect(mac.matches(randomUUID(), code, expected)).toBe(false);
  expect(mac.matches(id, code, expected.slice(2))).toBe(false);
});

it("rejects the exact expiry instant", () => {
  const expiry = new Date(1000);
  expect(expired(new Date(999), expiry)).toBe(false);
  expect(expired(new Date(1000), expiry)).toBe(true);
  expect(expired(new Date(1001), expiry)).toBe(true);
});

it("uses only the code, lifetime and disclaimer in both email bodies", () => {
  const code = generateOtp();
  const message = schoolOtpMessage(code, OTP.lifetimeMinutes);
  expect(message.subject === "Mã xác thực email trường StudentMart").toBe(true);
  const expected = [code, `Mã có hiệu lực trong ${OTP.lifetimeMinutes} phút.`, "Nếu bạn không yêu cầu, hãy bỏ qua email này."];
  expect(message.text === expected.join("\n")).toBe(true);
  expect(message.html.replace(/<\/?(?:p|strong)>/g, "") === expected.join("")).toBe(true);
});

it("parses strict SMTP settings and requires configuration only for production API startup", async () => {
  const secret = randomBytes(32).toString("hex");
  const config = loadConfig({ NODE_ENV: "production", AUTH_RATE_LIMIT_SECRET: secret });
  expect(() => VerificationModule.register(config)).toThrow(/SMTP_HOST/);
  const smtp = { SMTP_HOST: "localhost", SMTP_PORT: "1026", MAIL_FROM: "StudentMart <dev@example.invalid>" };
  for (const flag of ["false", "true"]) {
    const parsed = loadConfig({ ...smtp, SMTP_SECURE: flag });
    expect(parsed.SMTP_SECURE).toBe(flag === "true");
    expect(() => VerificationModule.register({ ...config, ...parsed, NODE_ENV: "production" })).not.toThrow();
  }
  for (const bad of [{ SMTP_SECURE: "1" }, { SMTP_USER: "u" }, { SMTP_PASSWORD: secret }, { MAIL_FROM: "bad" }]) {
    expect(() => loadConfig(bad)).toThrow();
  }
  for (const NODE_ENV of ["test", "development"]) {
    const sender = new SmtpEmailSender(loadConfig({ NODE_ENV }));
    await expect(sender.sendSchoolOtp("dev@example.invalid", generateOtp(), OTP.lifetimeMinutes)).rejects.toThrow("SMTP unavailable");
  }
});

it("resolves exact and parent university domains without matching public suffixes or spoofed names", () => {
  expect(candidateSchoolDomains("sv@hcmut.edu.vn")).toEqual(["hcmut.edu.vn"]);
  expect(candidateSchoolDomains("sv@student.hcmus.edu.vn")).toEqual(["student.hcmus.edu.vn", "hcmus.edu.vn"]);
  expect(candidateSchoolDomains("sv@gm.uit.edu.vn")).toEqual(["gm.uit.edu.vn", "uit.edu.vn"]);
  expect(candidateSchoolDomains("sv@fake-hcmut.edu.vn")).toEqual(["fake-hcmut.edu.vn"]);
  expect(candidateSchoolDomains("user@gmail.com")).toEqual(["gmail.com"]);
});
