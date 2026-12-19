import "reflect-metadata";
import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { inspect } from "node:util";
import { Logger } from "@nestjs/common";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import sharp from "sharp";
import { DataSource, In } from "typeorm";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { Account, AccountRole } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { School } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import type { EmailSender } from "../../src/modules/verification/business/email-sender";
import { generateOtp, OTP } from "../../src/modules/verification/business/otp";
import { SchoolEmailDomain, SchoolEmailOtp, SchoolEmailVerification } from "../../src/modules/verification/business/school-email.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { SeedSchoolEmailDomains1797160565011 } from "../../src/shared/database/migrations/1797160565011-SeedSchoolEmailDomains";
import { authApp } from "../support/auth-app";

class FakeEmailSender implements EmailSender {
  deliveries: { to: string; code: string; minutes: number }[] = [];
  onSend?: () => Promise<void>;

  async sendSchoolOtp(to: string, code: string, minutes: number) {
    this.deliveries.push({ to, code, minutes });
    await this.onSend?.();
  }
}

const sender = new FakeEmailSender();
const logStream = { write(_line: string) {} };
const path = "/api/v1/me/school-verification";
const contract = (name: string) => parse(readFileSync(resolve(__dirname, "../../../docs/contracts", name + ".openapi.yaml"), "utf8"));
const ajv = new Ajv({ strict: false });
addFormats(ajv);
ajv.addSchema(contract("accounts"), "accounts");
ajv.addSchema(contract("school-verification"), "verification");
const accountValid = ajv.getSchema("accounts#/components/schemas/PrivateAccount")!;
const valid = (name: string, body: unknown) => ajv.getSchema("verification#/components/schemas/SchoolVerification" + name)!(body);

type Member = { id: string; headers: { authorization: string }; login: () => Promise<{ account: Record<string, unknown> }> };
type Challenge = { id: string; code: string };
let source: DataSource;
let app: NestFastifyApplication;
let member: Member;
let school: School;
let domain: string;
let email: string;
const accounts: string[] = [];
const schools: string[] = [];

async function createMember(): Promise<Member> {
  const credentials = { email: `${randomUUID()}@example.invalid`, password: randomBytes(16).toString("hex") };
  const account = await new AccountsService(source.getRepository(Account)).create({ ...credentials, displayName: "Test" });
  accounts.push(account.id);
  const login = async () => {
    const response = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: credentials });
    expect(response.statusCode).toBe(200);
    return response.json();
  };
  const result = await login();
  return { id: account.id, headers: { authorization: `Bearer ${result.session.token}` }, login };
}

async function createSchool() {
  const record = await source.manager.save(School, { code: randomUUID(), name: "Test school" });
  schools.push(record.id);
  return record;
}

beforeAll(async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  source = await new DataSource(databaseOptions(config)).initialize();
  app = await authApp(source, [], {
    async upload() { return { publicId: randomUUID(), url: "https://example.invalid/avatar.png" }; },
    async destroy() {},
  }, undefined, { emailSender: sender }, logStream);
}, 30_000);

beforeEach(async () => {
  sender.deliveries = [];
  sender.onSend = undefined;
  member = await createMember();
  school = await createSchool();
  domain = `${randomUUID()}.invalid`;
  email = `student@${domain}`;
  await source.manager.insert(SchoolEmailDomain, { domain, schoolId: school.id });
});

afterEach(async () => {
  const accountId = In(accounts);
  await source.manager.delete(SchoolEmailOtp, { accountId });
  await source.manager.delete(SchoolEmailVerification, { accountId });
  await source.manager.delete(AuthSession, { accountId });
  await source.manager.delete(SchoolEmailDomain, { schoolId: In(schools) });
  await source.manager.delete(School, { id: In(schools) });
  await source.manager.delete(Account, { id: accountId });
  accounts.length = schools.length = 0;
});

afterAll(async () => {
  await app?.close();
  if (source?.isInitialized) await source.destroy();
});

async function request(actor: Member, route = "", payload?: object) {
  const response = await app.inject({
    method: payload ? "POST" : "GET", url: path + route, headers: actor.headers, payload,
  });
  expect(response.headers["cache-control"] === "no-store").toBe(true);
  const body = response.json();
  const schema = response.statusCode >= 400 ? "Error" :
    route === "/challenges" ? "ChallengeResponse" : route === "/verify" ? "VerifyResponse" : "Response";
  expect(valid(schema, body)).toBe(true);
  return { status: response.statusCode, body, retry: Number(response.headers["retry-after"]) };
}

const send = (address = email, who = member) => request(who, "/challenges", { email: address });
const verify = ({ id, code }: Challenge, who = member) => request(who, "/verify", { challengeId: id, code });
const status = async (who = member) => (await request(who)).body.verification;
const wrong = (c: Challenge) => ({ ...c, code: (c.code[0] === "0" ? "1" : "0") + c.code.slice(1) });
const stored = (id: string) => source.manager.findOneByOrFail(SchoolEmailOtp, { id });
const activeCount = () => source.manager.countBy(SchoolEmailOtp, { accountId: member.id, status: In(["PENDING", "SENDING"]) });

function expectError(response: Awaited<ReturnType<typeof request>>, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body.error.code === code).toBe(true);
}

async function issue(address = email, who = member): Promise<Challenge> {
  const count = sender.deliveries.length;
  const response = await send(address, who);
  expect(response.status).toBe(202);
  expect(sender.deliveries.length).toBe(count + 1);
  const mail = sender.deliveries[count];
  expect(mail.to === address.trim().toLowerCase() && mail.minutes === OTP.lifetimeMinutes).toBe(true);
  expect(/^\d{6}$/.test(mail.code)).toBe(true);
  expect(!Object.values(response.body.challenge).includes(mail.code)).toBe(true);
  return { id: response.body.challenge.id, code: mail.code };
}

async function age(id: string, ms = OTP.cooldownMs + 1000) {
  await source.query(`UPDATE "SchoolEmailOtp" SET
    "createdAt" = "createdAt" - $2 * interval '1 millisecond',
    "sentAt" = "sentAt" - $2 * interval '1 millisecond',
    "expiresAt" = "expiresAt" - $2 * interval '1 millisecond' WHERE id = $1`, [id, ms]);
}

it("rejects unsupported, inactive, suffix and subdomain addresses without sending", async () => {
  for (const address of ["a@example.invalid", `a@sub.${domain}`, email + ".invalid", "a@medvnu.edu.vn"]) {
    expectError(await send(address), 400, "UNSUPPORTED_SCHOOL_DOMAIN");
  }
  for (const key of ["accountId", "schoolId", "verifiedAt"]) {
    expectError(await request(member, "/challenges", { email, [key]: randomUUID() }), 400, "VALIDATION_ERROR");
  }
  expect(sender.deliveries.length).toBe(0);
  expect(await activeCount()).toBe(0);
});

it("recovers the pending challenge, stores only a MAC and returns the verified school across private account routes", async () => {
  const declared = await createSchool();
  await source.manager.update(Account, member.id, { declaredSchoolId: declared.id });
  const c = await issue(`  ${email.toUpperCase()}  `);
  const [row] = await source.query('SELECT * FROM "SchoolEmailOtp" WHERE id = $1', [c.id]);
  expect(/^[a-f0-9]{64}$/.test(row.codeHash) && !Object.values(row).includes(c.code)).toBe(true);
  expect(row.sentAt >= row.createdAt && row.expiresAt - row.createdAt === OTP.lifetimeMinutes * 60_000).toBe(true);
  const pending = (await status()).pendingChallenge;
  expect(pending.id === c.id && pending.maskedEmail === `s***@${domain}`).toBe(true);
  expect(Date.parse(pending.resendAvailableAt) - row.createdAt.getTime()).toBe(OTP.cooldownMs);
  const result = await verify({ ...c, id: c.id.toUpperCase() });
  expect(result.status).toBe(200);
  const label = result.body.schoolVerification;
  expect(label).toEqual({ status: "VERIFIED", school: { id: school.id, name: school.name }, verifiedAt: expect.any(String) });
  expect((await status()).pendingChallenge === null).toBe(true);
  expectError(await verify(c), 410, "OTP_EXPIRED");

  const { headers } = member;
  const url = "/api/v1/accounts/me";
  const me = await app.inject({ method: "GET", url, headers });
  const login = await member.login();
  const patch = await app.inject({ method: "PATCH", url, headers, payload: { bio: "Updated" } });
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
  const boundary = randomUUID();
  const avatar = await app.inject({
    method: "PUT", url: url + "/avatar", headers: { ...headers, "content-type": "multipart/form-data; boundary=" + boundary },
    payload: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`),
      png, Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
  expect([me.statusCode, patch.statusCode, avatar.statusCode]).toEqual([200, 200, 200]);
  for (const { account } of [me.json(), login, patch.json(), avatar.json()]) {
    expect(accountValid(account)).toBe(true);
    expect(account.declaredSchool.id === declared.id && account.email !== email).toBe(true);
    expect(account.schoolVerification).toEqual(label);
  }
});

it("commits every wrong attempt and locks the code at the limit", async () => {
  const c = await issue();
  for (let left = OTP.maxAttempts - 1; left >= 0; left--) {
    expectError(await verify(wrong(c)), 400, "OTP_INVALID");
    expect((await status()).pendingChallenge?.attemptsRemaining ?? 0).toBe(left);
  }
  expect((await stored(c.id)).status).toBe("LOCKED");
  expectError(await verify(c), 410, "OTP_EXPIRED");
});

it("expires old challenges and rejects stale email versions", async () => {
  const c = await issue();
  await age(c.id, OTP.lifetimeMinutes * 60_000 + 1000);
  expectError(await verify(c), 410, "OTP_EXPIRED");
  expect((await status()).pendingChallenge === null).toBe(true);
  const fresh = await issue();
  await source.manager.increment(SchoolEmailVerification, { accountId: member.id }, "emailVersion", 1);
  expectError(await verify(fresh), 410, "OTP_EXPIRED");
});

it("limits resends and replaces the previous challenge after cooldown", async () => {
  const c = await issue();
  const limited = await send();
  expectError(limited, 429, "RATE_LIMITED");
  expect(limited.retry > 0 && limited.retry <= OTP.cooldownMs / 1000).toBe(true);
  await age(c.id);
  const fresh = await issue();
  expectError(await verify(c), 410, "OTP_EXPIRED");
  expect((await verify(fresh)).status).toBe(200);
});

it("waits for the hourly account limit even across addresses", async () => {
  for (let i = 0; i < OTP.hourlyLimit; i++) {
    const c = await issue(`student${i}@${domain}`);
    if (i < OTP.hourlyLimit - 1) await age(c.id);
  }
  const limited = await send();
  expectError(limited, 429, "RATE_LIMITED");
  expect(limited.retry > OTP.cooldownMs / 1000 && limited.retry <= OTP.windowMs / 1000).toBe(true);
  expect(sender.deliveries.length).toBe(OTP.hourlyLimit);
});

it("serializes the last email quota slot across accounts and normalized addresses", async () => {
  const other = await createMember();
  for (let i = 0; i < OTP.hourlyLimit - 1; i++) {
    await age((await issue(email, i % 2 ? member : other)).id);
  }
  const result = await Promise.all([send(email), send(email.toUpperCase(), other)]);
  expect(result.map(r => r.status).sort()).toEqual([202, 429]);
  const blocked = result.find(r => r.status === 429)!;
  expect(blocked.retry > OTP.cooldownMs / 1000).toBe(true);
  expectError(await send(email, result[0].status === 429 ? member : other), 429, "RATE_LIMITED");
  expect(await source.manager.countBy(SchoolEmailOtp, { email })).toBe(OTP.hourlyLimit);
  expect(sender.deliveries.length).toBe(OTP.hourlyLimit);
});

it("allows one concurrent send per account and consumes a correct code once", async () => {
  const sent = await Promise.all([send(), send()]);
  expect(sent.map(r => r.status).sort()).toEqual([202, 429]);
  expect(await activeCount()).toBe(1);
  expect(sender.deliveries.length).toBe(1);
  const c = { id: sent.find(r => r.status === 202)!.body.challenge.id, code: sender.deliveries[0].code };
  const attempts = await Promise.all(Array.from({ length: 5 }, () => verify(c)));
  expect(attempts.map(r => r.status).sort()).toEqual([200, 410, 410, 410, 410]);
  expect(await activeCount()).toBe(0);
});

it("serializes the final wrong attempt with a correct attempt", async () => {
  const c = await issue();
  for (let i = 1; i < OTP.maxAttempts; i++) expectError(await verify(wrong(c)), 400, "OTP_INVALID");
  const [last, correct] = await Promise.all([verify(wrong(c)), verify(c)]);
  const row = await stored(c.id);
  if (correct.status === 200) {
    expectError(last, 410, "OTP_EXPIRED");
    expect(row.status).toBe("CONSUMED");
    expect(row.attempts).toBe(OTP.maxAttempts - 1);
    expect((await status()).status).toBe("VERIFIED");
  } else {
    expectError(correct, 410, "OTP_EXPIRED");
    expectError(last, 400, "OTP_INVALID");
    expect(row.status).toBe("LOCKED");
    expect(row.attempts).toBe(OTP.maxAttempts);
    expect((await status()).status).toBe("UNVERIFIED");
  }
});

async function waitForWaiter(blocker: number) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const [row] = await source.query("SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [blocker]);
    if (row) return row.pid as number;
    await delay(15);
  }
  throw new Error("Timed out waiting for the account lock queue");
}

for (const change of [true, false]) {
  for (const verifyFirst of [true, false]) {
    const action = change ? "email change" : "resend";
    it(`queues verification ${verifyFirst ? "before" : "after"} ${action} on the same account`, async () => {
      const c = await issue();
      await age(c.id);
      const sendAgain = () => send(change ? `new@${domain}` : email);
      const runner = source.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      const calls: ReturnType<typeof request>[] = [];
      try {
        const [{ pid }] = await runner.query('SELECT pg_backend_pid() AS pid FROM "Account" WHERE id=$1 FOR UPDATE', [member.id]);
        calls.push(verifyFirst ? verify(c) : sendAgain());
        const firstPid = await waitForWaiter(pid);
        calls.push(verifyFirst ? sendAgain() : verify(c));
        await waitForWaiter(firstPid);
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
        await Promise.allSettled(calls);
      }
      const [verification, creation] = await Promise.all(verifyFirst ? calls : calls.reverse());
      if (verifyFirst) expect(verification.status).toBe(200);
      else expectError(verification, 410, "OTP_EXPIRED");
      const keepsLabel = verifyFirst && !change;
      if (keepsLabel) expectError(creation, 409, "ALREADY_VERIFIED");
      else expect(creation.status).toBe(202);
      expect((await status()).status).toBe(keepsLabel ? "VERIFIED" : "UNVERIFIED");
      expect(await activeCount()).toBe(keepsLabel ? 0 : 1);
    }, 30_000);
  }
}

it("reveals prior ownership only after the right code and retires the losing challenge", async () => {
  const other = await createMember();
  expect((await verify(await issue())).status).toBe(200);
  const c = await issue(email, other);
  expectError(await verify(wrong(c), other), 400, "OTP_INVALID");
  expectError(await verify(c, other), 409, "SCHOOL_EMAIL_IN_USE");
  expect((await status(other)).pendingChallenge === null).toBe(true);
  expectError(await verify(c, other), 410, "OTP_EXPIRED");
});

it("assigns a shared email to only one concurrent verifier", async () => {
  const other = await createMember();
  const first = await issue();
  const second = await issue(email, other);
  const responses = await Promise.all([verify(first), verify(second, other)]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  expectError(responses.find(r => r.status === 409)!, 409, "SCHOOL_EMAIL_IN_USE");
  const states = await Promise.all([status(), status(other)]);
  expect(states.every(s => s.pendingChallenge === null)).toBe(true);
  expect(states.filter(s => s.status === "VERIFIED").length).toBe(1);
});

it("revokes only on committed email changes, even if SMTP later fails", async () => {
  const c = await issue();
  expect((await verify(c)).status).toBe(200);
  expectError(await send(), 409, "ALREADY_VERIFIED");
  expectError(await send("bad"), 400, "VALIDATION_ERROR");
  expectError(await send("test@example.invalid"), 400, "UNSUPPORTED_SCHOOL_DOMAIN");
  expectError(await send(`new@${domain}`), 429, "RATE_LIMITED");
  expect((await status()).status).toBe("VERIFIED");
  await age(c.id);
  sender.onSend = async () => { throw new Error("Unavailable"); };
  expectError(await send(`new@${domain}`), 503, "EMAIL_DELIVERY_FAILED");
  expect((await status()).status).toBe("UNVERIFIED");
  const record = await source.manager.findOneByOrFail(SchoolEmailVerification, { accountId: member.id });
  expect(record.emailVersion).toBe(2);
  expectError(await verify(c), 410, "OTP_EXPIRED");
});

it("rechecks the active domain on verification but preserves issued labels", async () => {
  const c = await issue();
  const setActive = (active: boolean) => source.manager.update(SchoolEmailDomain, { domain }, { active });
  await setActive(false);
  expectError(await verify(c), 400, "UNSUPPORTED_SCHOOL_DOMAIN");
  await setActive(true);
  expect((await verify(c)).status).toBe(200);
  await setActive(false);
  expect((await status()).status).toBe("VERIFIED");
});

it("ignores failed deliveries for cooldown but counts each against hourly quota", async () => {
  sender.onSend = async () => { throw new Error("Unavailable"); };
  for (let i = 1; i < OTP.hourlyLimit; i++) expectError(await send(), 503, "EMAIL_DELIVERY_FAILED");
  const rows = await source.manager.findBy(SchoolEmailOtp, { accountId: member.id });
  expect(rows.length).toBe(OTP.hourlyLimit - 1);
  expect(rows.every(r => r.status === "FAILED" && !r.sentAt)).toBe(true);
  expectError(await verify({ id: rows[0].id, code: sender.deliveries[0].code }), 410, "OTP_EXPIRED");
  sender.onSend = undefined;
  const c = await issue();
  await age(c.id);
  expectError(await send(), 429, "RATE_LIMITED");
});

for (const replace of [false, true]) {
  it(`rejects a delayed SMTP result for a ${replace ? "superseded" : "stale"} challenge`, async () => {
    let release!: () => void;
    let notify!: () => void;
    const sending = new Promise<void>(resolve => { notify = resolve; });
    const paused = new Promise<void>(resolve => { release = resolve; });
    sender.onSend = async () => {
      sender.onSend = undefined;
      notify();
      await paused;
    };
    const late = send();
    let original: Challenge;
    let fresh: Challenge | undefined;
    try {
      await Promise.race([sending, late.then(() => { throw new Error("Delivery did not start"); })]);
      const row = await source.manager.findOneByOrFail(SchoolEmailOtp, { accountId: member.id, status: "SENDING" });
      original = { id: row.id, code: sender.deliveries[0].code };
      expect((await status()).pendingChallenge === null).toBe(true);
      expectError(await verify(original), 410, "OTP_EXPIRED");
      await age(row.id, (replace ? OTP.cooldownMs : OTP.sendingTimeoutMs) + 1000);
      if (replace) fresh = await issue();
    } finally {
      release();
    }
    expectError(await late, 410, "OTP_EXPIRED");
    expectError(await verify(original), 410, "OTP_EXPIRED");
    expect((await stored(original.id)).sentAt === null).toBe(true);
    if (!fresh) fresh = await issue();
    expect((await status()).pendingChallenge.id === fresh.id).toBe(true);
    expect(await activeCount()).toBe(1);
    expect((await verify(fresh)).status).toBe(200);
  });
}

it("hides foreign challenges and leaves their attempt counts alone", async () => {
  const other = await createMember();
  const c = await issue(email, other);
  const foreign = await verify(c);
  const missing = await verify({ ...c, id: randomUUID() });
  for (const result of [foreign, missing]) expectError(result, 404, "NOT_FOUND");
  expect(foreign.body.error.message === missing.body.error.message).toBe(true);
  expect((await stored(c.id)).attempts).toBe(0);
});

it("keeps codes, addresses and provider diagnostics out of responses and logs", async () => {
  const marker = randomUUID();
  const results: unknown[] = [];
  const logs: string[] = [];
  const capture = (...args: unknown[]) => { logs.push(inspect(args, { depth: 4, getters: false })); };
  const spies = [];
  try {
    for (const name of ["log", "debug", "info", "warn", "error", "trace"] as const) {
      spies.push(vi.spyOn(console, name).mockImplementation(capture));
    }
    for (const name of ["log", "warn", "error", "debug", "verbose", "fatal"] as const) {
      spies.push(vi.spyOn(Logger, name).mockImplementation(capture));
      spies.push(vi.spyOn(Logger.prototype, name).mockImplementation(capture));
    }
    const httpLogs = vi.spyOn(logStream, "write").mockImplementation(capture);
    spies.push(httpLogs);
    const success = await send();
    expect(success.status).toBe(202);
    results.push(success.body, await status());
    const c = { id: success.body.challenge.id, code: sender.deliveries[0].code };
    const invalid = await verify(wrong(c));
    expectError(invalid, 400, "OTP_INVALID");
    results.push(invalid.body);
    await age(c.id, OTP.lifetimeMinutes * 60_000 + 1000);
    const expired = await verify(c);
    expectError(expired, 410, "OTP_EXPIRED");
    results.push(expired.body);
    sender.onSend = async () => { throw new Error(marker + email + sender.deliveries.at(-1)!.code); };
    const failed = await send();
    expectError(failed, 503, "EMAIL_DELIVERY_FAILED");
    results.push(failed.body);
    sender.onSend = undefined;
    const accepted = await send();
    results.push(accepted.body);
    const verified = await verify({ id: accepted.body.challenge.id, code: sender.deliveries.at(-1)!.code });
    expect(verified.status).toBe(200);
    results.push(verified.body);
    const codes = [wrong(c).code, ...sender.deliveries.map(m => m.code)];
    const leaks = (output: string) => output.includes(email) || output.includes(marker) ||
      codes.some(code => new RegExp(`\\b${code}\\b`).test(output));
    expect(httpLogs.mock.calls.length > 0).toBe(true);
    expect(leaks(JSON.stringify(results))).toBe(false);
    expect(logs.some(leaks)).toBe(false);
  } finally {
    for (const spy of spies.reverse()) spy.mockRestore();
  }
});

it("protects schools referenced by a domain or a verified account and deletes unused schools", async () => {
  await source.manager.update(Account, member.id, { role: AccountRole.ADMIN });
  const remove = async (id: string) => app.inject({
    method: "DELETE", url: "/api/v1/admin/catalog/schools/" + id, headers: member.headers,
  });
  const checkBlocked = async () => {
    const result = await remove(school.id);
    expect(result.statusCode).toBe(409);
    expect(result.json().error.code === "CATALOG_IN_USE").toBe(true);
    expect(await source.manager.existsBy(School, { id: school.id })).toBe(true);
  };
  await checkBlocked();
  expect((await verify(await issue())).status).toBe(200);
  await source.manager.delete(SchoolEmailDomain, { domain });
  await checkBlocked();
  expect((await remove((await createSchool()).id)).statusCode).toBe(204);
});

it("requires an active session and returns no-store errors on every route", async () => {
  await source.manager.update(Account, member.id, { loginDisabledAt: new Date() });
  const actors = [
    { ...member, headers: {} },
    { ...member, headers: { authorization: "Bearer " + randomBytes(32).toString("base64url") } },
    member,
  ];
  for (const actor of actors) {
    for (const [route, payload] of [["", undefined], ["/challenges", { email }], ["/verify", { challengeId: randomUUID(), code: generateOtp() }]] as const) {
      const result = await request(actor as Member, route, payload);
      if (actor === member) expectError(result, 403, "FORBIDDEN");
      else expectError(result, 401, "UNAUTHENTICATED");
    }
  }
  expect(sender.deliveries.length).toBe(0);
});

it("seeds the expected sixteen domains and fails safely on missing schools or conflicting mappings", async () => {
  const expected = {
    HCMUT: ["hcmut"], HCMUS: ["hcmus", "student.hcmus"], HCMUSSH: ["hcmussh"],
    IU: ["hcmiu", "student.hcmiu"], UIT: ["uit", "gm.uit"], UEL: ["uel", "st.uel"],
    AGU: ["agu", "student.agu"], UHS: ["uhsvnu", "medvnu", "student.medvnu"], IER: ["hcmier"],
  };
  const domains = Object.entries(expected).flatMap(([code, entries]) => entries.map(name => ({
    code, domain: name + ".edu.vn", active: !name.endsWith("medvnu"),
  })));
  const migration = new SeedSchoolEmailDomains1797160565011();
  const runner = source.createQueryRunner();
  await runner.connect();
  await runner.startTransaction();
  try {
    const rows = () => runner.query(`SELECT s.code, d.domain, d.active FROM "SchoolEmailDomain" d
      JOIN "School" s ON s.id=d."schoolId" WHERE d.domain = ANY($1)`, [domains.map(d => d.domain)]);
    const initial = await rows();
    expect(initial).toHaveLength(16);
    expect(initial).toEqual(expect.arrayContaining(domains));
    await runner.query(`UPDATE "School" SET name='Existing' WHERE code='AGU'`);
    const readSchools = () => runner.query(`SELECT id,code,name FROM "School" WHERE code IN ('AGU','IER') ORDER BY code`);
    const before = await readSchools();
    await migration.up(runner);
    await migration.up(runner);
    expect(await readSchools()).toEqual(before);
    expect(await rows()).toEqual(expect.arrayContaining(domains));
    await expect(migration.down()).rejects.toThrow("forward-only");
    await runner.query(`UPDATE "SchoolEmailDomain" SET "schoolId"=$1 WHERE domain='hcmut.edu.vn'`, [school.id]);
    await expect(migration.up(runner)).rejects.toThrow(/does not belong/);
    await runner.query(`UPDATE "School" SET code=$1 WHERE code='HCMUT'`, [randomUUID()]);
    await expect(migration.up(runner)).rejects.toThrow(/Missing school code/);
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
});

it("serves the three documented operations, keeps existing schemas and resolves Swagger references", async () => {
  const response = await app.inject({ method: "GET", url: "/api/docs/openapi.json" });
  expect(response.statusCode).toBe(200);
  const swagger = response.json();
  const verification = contract("school-verification");
  for (const [relative, item] of Object.entries(verification.paths)) {
    expect(swagger.paths["/api/v1" + relative]).toEqual(item);
  }
  const original = { ...contract("accounts").components.schemas, ...contract("listings").components.schemas, ...contract("chat").components.schemas };
  expect(swagger.components.schemas).toMatchObject(original);
  for (const [key, schema] of Object.entries(verification.components.schemas)) {
    expect(original[key]).toBeUndefined();
    expect(swagger.components.schemas[key]).toEqual(schema);
  }
  const missing = new Set<string>();
  for (const [, ref] of JSON.stringify(swagger).matchAll(/"\$ref":"#\/([^"]+)"/g)) {
    if (!ref.split("/").reduce((current, part) => current?.[part], swagger)) missing.add(ref);
  }
  expect([...missing]).toEqual([]);
});

it("returns a safe delivery failure without SMTP in non-production", async () => {
  const unconfigured = await authApp(source);
  try {
    const response = await unconfigured.inject({
      method: "POST", url: path + "/challenges", headers: member.headers, payload: { email },
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code === "EMAIL_DELIVERY_FAILED").toBe(true);
    expect(await activeCount()).toBe(0);
  } finally {
    await unconfigured.close();
  }
});

it("counts stale SENDING rows until the hourly window slides past them", async () => {
  for (let i = 0; i < OTP.hourlyLimit; i++) {
    const c = await issue();
    await source.manager.update(SchoolEmailOtp, c.id, { status: "SENDING", sentAt: null });
    await age(c.id, OTP.sendingTimeoutMs + 1000);
  }
  expectError(await send(), 429, "RATE_LIMITED");
  await source.manager.createQueryBuilder().update(SchoolEmailOtp)
    .set({ createdAt: () => `"createdAt" - interval '1 hour'`, expiresAt: () => `"expiresAt" - interval '1 hour'` })
    .where({ accountId: member.id }).execute();
  expect((await send()).status).toBe(202);
});
