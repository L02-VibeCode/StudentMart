import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { DataSource, In } from "typeorm";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { School, Area } from "../../src/modules/accounts/business/catalog.entity";
import { Listing, ListingCategory } from "../../src/modules/listings/business/listing.entity";
import { Conversation } from "../../src/modules/chat/business/conversation.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { SchoolEmailChallenge } from "../../src/modules/verification/school-challenge.entity";
import { SchoolVerificationService } from "../../src/modules/verification/school-verification.service";
import { authApp } from "../support/auth-app";

let source: DataSource;
let app: NestFastifyApplication;
const ids: string[] = [];
const headers: { authorization: string }[] = [];
const schoolId = randomUUID();
const schoolCode = `TEST_${randomUUID()}`;
const listingId = randomUUID();
const captured = new Map<string, string>();
const email = `otp-${randomUUID()}@example.test`;
let failMail = false;
const call = (method: "GET" | "POST", url: string, actor: number, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers: headers[actor], ...(payload ? { payload } : {}) });

beforeAll(async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || !["localhost", "127.0.0.1"].includes(new URL(config.DATABASE_URL).hostname)) throw new Error("Requires local test database");
  source = new DataSource(databaseOptions(config)); await source.initialize();
  await source.getRepository(School).insert({ id: schoolId, code: schoolCode, name: "Integration test school" });
  const accounts = new AccountsService(source.getRepository(Account));
  const password = `T-${randomUUID()}`;
  const emails: string[] = [];
  for (let i = 0; i < 3; i++) {
    const loginEmail = `chat-${randomUUID()}@example.test`; emails.push(loginEmail);
    ids.push((await accounts.create({ email: loginEmail, password, displayName: `Integration member ${i}` })).id);
  }
  const verification = new SchoolVerificationService(source, loadConfig({ NODE_ENV: "test", AUTH_RATE_LIMIT_SECRET: "test-secret-not-for-deployment-123456", SCHOOL_EMAIL_DOMAINS: JSON.stringify({ [schoolCode]: ["example.test"] }) }), {
    async send(address, code) { if (failMail) throw new Error("SMTP unavailable"); captured.set(address, code); },
  });
  app = await authApp(source, [], undefined, undefined, verification);
  for (const loginEmail of emails) {
    const response = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: loginEmail, password } });
    expect(response.statusCode).toBe(200);
    headers.push({ authorization: `Bearer ${response.json().session.token}` });
  }
  const area = await source.getRepository(Area).findOneByOrFail({});
  const category = await source.getRepository(ListingCategory).findOneByOrFail({});
  await source.getRepository(Listing).insert({ id: listingId, ownerId: ids[0], categoryId: category.id, areaId: area.id,
    type: "BUY", title: "Integration test listing", description: "Integration test only", price: null, budget: 100000,
    condition: null, exchangeWanted: null, status: "OPEN", version: 1 });
}, 30000);

afterAll(async () => {
  if (app) await app.close();
  if (source?.isInitialized) {
    await source.getRepository(Conversation).delete({ listingId });
    await source.getRepository(Listing).delete(listingId);
    if (ids.length) {
      await source.getRepository(SchoolEmailChallenge).delete({ accountId: In(ids) });
      await source.getRepository(AuthSession).delete({ accountId: In(ids) });
      await source.getRepository(Account).delete({ id: In(ids) });
    }
    await source.getRepository(School).delete(schoolId); await source.destroy();
  }
});

it("public search/detail return persisted listings without private account fields", async () => {
  const search = await app.inject({ method: "GET", url: "/api/v1/listings?q=Integration%20test%20listing" });
  expect(search.statusCode).toBe(200);
  expect(search.json().items.some((l: { id: string }) => l.id === listingId)).toBe(true);
  const detail = await app.inject({ method: "GET", url: `/api/v1/listings/${listingId}` });
  expect(detail.statusCode).toBe(200);
  expect(detail.json().listing).toMatchObject({ id: listingId, type: "BUY", budget: 100000 });
  expect(Object.keys(detail.json().listing.owner).sort()).toEqual(["avatarUrl", "displayName", "id"]);
  expect((await app.inject({ method: "GET", url: "/api/v1/listings?offset=-1" })).statusCode).toBe(400);
});
it("OTP uses an exact school allowlist; request never exposes code/hash; cooldown is durable", async () => {
  expect((await call("POST", "/accounts/me/school-verification/request", 1, { schoolId, email: `test@evil.example.test` })).statusCode).toBe(400);
  const r = await call("POST", "/accounts/me/school-verification/request", 1, { schoolId, email });
  expect(r.statusCode).toBe(201); expect(Object.keys(r.json()).sort()).toEqual(["expiresAt", "retryAfter"]);
  expect(captured.get(email)).toMatch(/^\d{6}$/);
  expect((await call("POST", "/accounts/me/school-verification/request", 1, { schoolId, email })).statusCode).toBe(429);
});
it("five wrong OTP attempts persist; expired codes are rejected", async () => {
  const real = captured.get(email)!; const wrong = real === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) expect((await call("POST", "/accounts/me/school-verification/confirm", 1, { code: wrong })).statusCode).toBe(400);
  expect((await source.getRepository(SchoolEmailChallenge).findOneByOrFail({ accountId: ids[1] })).attempts).toBe(5);
  expect((await call("POST", "/accounts/me/school-verification/confirm", 1, { code: real })).statusCode).toBe(400);
  await source.getRepository(SchoolEmailChallenge).update(ids[1], { attempts: 0, expiresAt: new Date(Date.now() - 1000) });
  expect((await call("POST", "/accounts/me/school-verification/confirm", 1, { code: real })).statusCode).toBe(400);
});
it("SMTP failure rolls back; valid OTP updates real profile; replay and email reuse are rejected", async () => {
  await source.getRepository(SchoolEmailChallenge).update(ids[1], { lastSentAt: new Date(Date.now() - 61000) });
  failMail = true;
  expect((await call("POST", "/accounts/me/school-verification/request", 1, { schoolId, email })).statusCode).toBe(503);
  failMail = false;
  expect((await call("POST", "/accounts/me/school-verification/request", 1, { schoolId, email })).statusCode).toBe(201);
  const code = captured.get(email)!;
  expect((await call("POST", "/accounts/me/school-verification/confirm", 1, { code })).statusCode).toBe(201);
  const profile = (await call("GET", "/accounts/me", 1)).json().account;
  expect(profile.schoolVerification).toMatchObject({ status: "VERIFIED", school: { id: schoolId } });
  expect(profile.verifiedSchoolEmail).toBeUndefined();
  expect((await call("POST", "/accounts/me/school-verification/confirm", 1, { code })).statusCode).toBe(400);
  expect((await call("POST", "/accounts/me/school-verification/request", 2, { schoolId, email })).statusCode).toBe(201);
  expect((await call("POST", "/accounts/me/school-verification/confirm", 2, { code: captured.get(email)! })).statusCode).toBe(409);
});
