import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DataSource, In, type QueryRunner } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { Area } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { ChatMessage, Conversation } from "../../src/modules/chat/business/conversation.entity";
import { Listing } from "../../src/modules/listings/business/listing.entity";
import { AccountBlock, Report } from "../../src/modules/moderation/business/moderation.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

type Member = { id: string; token: string };
type Method = "GET" | "PUT" | "POST" | "DELETE";
type Reply = { status: number; body: any; headers: Record<string, unknown> };
let source: DataSource;
let app: NestFastifyApplication;
const accountIds: string[] = [];
const sent: string[] = [];
const areaId = randomUUID();
const categoryId = randomUUID();

beforeAll(async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  source = await new DataSource(databaseOptions(config)).initialize();
  app = await authApp(source, [], undefined, undefined, {
    messageHooks: [{ async onMessageSent(_, message) { sent.push(message.id); } }],
  });
  await source.getRepository(Area).save({ id: areaId, code: `mod-${randomUUID()}`, name: "Moderation area" });
  await source.query('INSERT INTO "ListingCategory" (id, code, name) VALUES ($1, $2, $3)', [categoryId, `mod-${randomUUID()}`, "Moderation category"]);
}, 60000);

afterAll(async () => {
  await app?.close();
  if (!source?.isInitialized) return;
  try {
    if (accountIds.length) {
      await source.getRepository(Report).delete({ reporterId: In(accountIds) });
      await source.getRepository(AccountBlock).delete({ blockerId: In(accountIds) });
      await source.getRepository(ChatMessage).delete({ senderId: In(accountIds) });
      await source.getRepository(Conversation).delete({ ownerId: In(accountIds) });
      await source.query('DELETE FROM "ListingMutation" WHERE "actorId" = ANY($1::uuid[])', [accountIds]);
      await source.getRepository(Listing).delete({ ownerId: In(accountIds) });
      await source.getRepository(AuthSession).delete({ accountId: In(accountIds) });
      await source.getRepository(Account).delete({ id: In(accountIds) });
    }
    await source.query('DELETE FROM "ListingCategory" WHERE id = $1', [categoryId]);
    await source.getRepository(Area).delete(areaId);
  } finally {
    await source.destroy();
  }
}, 60000);

async function api(method: Method, url: string, actor?: Member, payload?: object, key?: string): Promise<Reply> {
  const response = await app.inject({
    method, url: "/api/v1" + url,
    headers: { ...(actor && { authorization: "Bearer " + actor.token }), ...(key && { "idempotency-key": key }) },
    ...(payload && { payload }),
  });
  if (url.startsWith("/reports") || url.startsWith("/me/blocks")) expect(response.headers["cache-control"]).toBe("no-store");
  return { status: response.statusCode, body: response.body ? response.json() : null, headers: response.headers };
}

function expectError(reply: Reply, status: number, code: string) {
  expect(reply.status).toBe(status);
  expect(reply.body).toEqual({ error: {
    code, message: expect.any(String), requestId: expect.any(String),
    ...(reply.body.error.fields && { fields: expect.any(Object) }),
  } });
}

async function member(): Promise<Member> {
  const password = randomUUID();
  const account = await new AccountsService(source.getRepository(Account)).create({
    email: `mod-${randomUUID()}@example.invalid`, displayName: "Moderation fixture", password,
  });
  accountIds.push(account.id);
  const result = await api("POST", "/auth/login", undefined, { email: account.email, password });
  expect(result.status).toBe(200);
  return { id: account.id, token: result.body.session.token };
}

async function listing(owner: Member): Promise<string> {
  const result = await api("POST", "/listings", owner, {
    title: "Moderation fixture", description: "Synthetic listing", type: "BUY", budget: null, categoryId, areaId, mediaIds: [],
  }, randomUUID());
  expect(result.status).toBe(201);
  return result.body.listing.id;
}

const transition = (owner: Member, id: string, action: "CLOSE" | "COMPLETE" | "REMOVE") =>
  api("POST", `/me/listings/${id}/transitions`, owner, { action, expectedVersion: 1 }, randomUUID());
const report = (actor: Member, targetType: "LISTING" | "ACCOUNT", targetId: string, extra = {}) =>
  api("POST", "/reports", actor, { targetType, targetId, reason: "SPAM", ...extra });
const block = (actor: Member, id: string) => api("PUT", "/me/blocks/" + id, actor);
const unblock = (actor: Member, id: string) => api("DELETE", "/me/blocks/" + id, actor);
const blocks = (actor: Member, query = "") => api("GET", "/me/blocks" + query, actor);
const open = (actor: Member, listingId: string) => api("POST", "/conversations", actor, { listingId });
const send = (actor: Member, id: string, key = randomUUID()) =>
  api("POST", `/conversations/${id}/messages`, actor, { text: key }, key);

async function pair() {
  const [buyer, owner] = (await Promise.all([member(), member()])).sort((a, b) => a.id < b.id ? -1 : 1);
  const listingId = await listing(owner);
  const result = await open(buyer, listingId);
  expect(result.status).toBe(201);
  return { buyer, owner, listingId, id: result.body.conversation.id as string };
}

describe("report targets and duplicate handling", { timeout: 60000 }, () => {
  for (const type of ["LISTING", "ACCOUNT"] as const) {
    it(`checks current ${type} access before replay and keeps each reporter's own content`, async () => {
      const owner = await member(), a = await member(), b = await member();
      const listingId = await listing(owner);
      const id = type === "LISTING" ? listingId : owner.id;
      const first = await report(a, type, id.toUpperCase(), { description: "  detail  " });
      expect(first.status).toBe(201);
      expect(first.body).toEqual({ report: {
        id: expect.any(String), targetType: type, targetId: id, reason: "SPAM",
        description: "detail", createdAt: expect.any(String), status: "PENDING",
      } });
      const again = await report(a, type, id, { description: "detail" });
      expect(again.status).toBe(200);
      expect(again.body).toEqual(first.body);
      expectError(await report(a, type, id, { description: "changed" }), 409, "REPORT_ALREADY_PENDING");
      expectError(await report(a, type, id, { description: "detail", reason: "SCAM" }), 409, "REPORT_ALREADY_PENDING");
      const other = await report(b, type, id);
      expect(other.status).toBe(201);
      expect(other.body.report.id).not.toBe(first.body.report.id);
      expect(other.body.report.description).toBeNull();
      expect(await source.manager.countBy(Report, type === "LISTING" ? { targetListingId: id } : { targetAccountId: id })).toBe(2);
      expect(await source.manager.countBy(AccountBlock, { blockerId: In([a.id, b.id]) })).toBe(0);
      expectError(await report(owner, type, id.toUpperCase()), 409, "CANNOT_TARGET_SELF");
      expect((await transition(owner, listingId, "CLOSE")).status).toBe(200);
      expectError(await report(a, type, id, { description: "detail" }), 404, "NOT_FOUND");
      expectError(await report(a, type, id), 404, "NOT_FOUND");
    });

    it(`creates exactly one pending ${type} report for five concurrent requests`, async () => {
      const owner = await member(), a = await member();
      const listingId = await listing(owner);
      const id = type === "LISTING" ? listingId : owner.id;
      const replies = await Promise.all(Array.from({ length: 5 }, () => report(a, type, id)));
      expect(replies.map(r => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
      const rows = await source.manager.findBy(Report, { reporterId: a.id });
      expect(rows).toHaveLength(1);
      for (const r of replies) expect(r.body.report.id).toBe(rows[0].id);
    });
  }

  for (const action of ["CLOSE", "COMPLETE", "REMOVE"] as const) {
    it(`checks personal membership and removal precedence after ${action}`, async () => {
      const { owner, buyer, listingId } = await pair();
      const second = await member(), stranger = await member();
      expect((await open(second, listingId)).status).toBe(201);
      expect((await transition(owner, listingId, action)).status).toBe(200);
      for (const actor of [buyer, second]) {
        const response = await report(actor, "LISTING", listingId);
        if (action === "REMOVE") expectError(response, 404, "NOT_FOUND");
        else expect(response.status).toBe(201);
      }
      expectError(await report(stranger, "LISTING", listingId), 404, "NOT_FOUND");
      expectError(await report(stranger, "LISTING", randomUUID()), 404, "NOT_FOUND");
      const own = await report(owner, "LISTING", listingId);
      if (action === "REMOVE") expectError(own, 404, "NOT_FOUND");
      else expectError(own, 409, "CANNOT_TARGET_SELF");
    });
  }

  it("does not infer contact from separate conversations on the same listing", async () => {
    const { buyer, owner, listingId } = await pair();
    const other = await member(), stranger = await member();
    expect((await open(other, listingId)).status).toBe(201);
    for (const id of [other.id, stranger.id, randomUUID()]) {
      expectError(await report(buyer, "ACCOUNT", id), 404, "NOT_FOUND");
      expectError(await block(buyer, id), 404, "NOT_FOUND");
    }
    expect((await report(owner, "ACCOUNT", buyer.id)).status).toBe(201);
    expect((await block(owner, other.id)).status).toBe(201);
    expect(await source.manager.countBy(Report, { targetAccountId: other.id })).toBe(0);
    expect((await report(other, "ACCOUNT", owner.id)).status).toBe(201);
    expect((await report(other, "LISTING", listingId)).status).toBe(201);
  });
});

describe("directional blocks", { timeout: 60000 }, () => {
  it("keeps an existing block after the last open listing closes and allows repeated deletion", async () => {
    const actor = await member(), owner = await member();
    const id = await listing(owner);
    expectError(await block(actor, actor.id.toUpperCase()), 409, "CANNOT_TARGET_SELF");
    const first = await block(actor, owner.id.toUpperCase());
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ block: {
      account: { id: owner.id, displayName: "Moderation fixture", avatarUrl: null }, blockedAt: expect.any(String),
    } });
    expect(await source.manager.countBy(Report, { reporterId: actor.id })).toBe(0);
    expect((await transition(owner, id, "CLOSE")).status).toBe(200);
    const again = await block(actor, owner.id);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect((await blocks(actor)).body).toEqual({ items: [first.body.block], nextCursor: null });
    expect((await blocks(owner)).body).toEqual({ items: [], nextCursor: null });
    expectError(await report(actor, "ACCOUNT", owner.id), 404, "NOT_FOUND");
    expectError(await report(owner, "ACCOUNT", actor.id), 404, "NOT_FOUND");
    expectError(await block(owner, actor.id), 404, "NOT_FOUND");
    for (const target of [owner.id, owner.id, actor.id.toUpperCase(), randomUUID()]) {
      const reply = await unblock(actor, target);
      expect(reply.status).toBe(204);
      expect(reply.body).toBeNull();
    }
    expect((await blocks(actor)).body.items).toEqual([]);
    expectError(await block(actor, owner.id), 404, "NOT_FOUND");
  });

  it("paginates equal timestamps and sub-millisecond differences with an actor-bound signature", async () => {
    const actor = await member(), incoming = await member();
    await listing(actor);
    expect((await block(incoming, actor.id)).status).toBe(201);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const target = await member();
      await listing(target);
      expect((await block(actor, target.id)).status).toBe(201);
      ids.push(target.id);
    }
    ids.sort();
    await source.query(`UPDATE "AccountBlock" SET "createdAt" = '2026-12-01 10:00:00.123456+00'::timestamptz
       + CASE WHEN "blockedId" = $2 THEN interval '1 microsecond' ELSE interval '0' END WHERE "blockerId" = $1`, [actor.id, ids[0]]);
    const seen: string[] = [];
    let query = "?limit=1";
    for (let i = 0; i < ids.length; i++) {
      const page = await blocks(actor, query);
      expect(page.status).toBe(200);
      expect(page.body.items).toHaveLength(1);
      expect(page.body.items[0]).toEqual({
        account: { id: expect.any(String), displayName: "Moderation fixture", avatarUrl: null }, blockedAt: expect.any(String),
      });
      seen.push(page.body.items[0].account.id);
      if (i === ids.length - 1) expect(page.body.nextCursor).toBeNull();
      else {
        expect(page.body.nextCursor).toEqual(expect.any(String));
        query = "?limit=1&cursor=" + encodeURIComponent(page.body.nextCursor);
        expectError(await blocks(actor, query + "a"), 400, "INVALID_CURSOR");
        expectError(await blocks(incoming, query), 400, "INVALID_CURSOR");
      }
    }
    expect(seen).toEqual([ids[0], ids[3], ids[2], ids[1]]);
  });

  it("serializes mutual reports and blocks and only resumes contact after both deletes", async () => {
    const { buyer, owner, id } = await pair();
    const reports = await Promise.all([report(buyer, "ACCOUNT", owner.id), report(owner, "ACCOUNT", buyer.id)]);
    expect(reports.map(r => r.status)).toEqual([201, 201]);
    const created = await Promise.all([block(buyer, owner.id), block(owner, buyer.id)]);
    expect(created.map(r => r.status)).toEqual([201, 201]);
    const both = In([buyer.id, owner.id]);
    expect(await source.manager.countBy(Report, { reporterId: both, targetAccountId: both, status: "PENDING" })).toBe(2);
    expect(await source.manager.countBy(AccountBlock, { blockerId: both })).toBe(2);
    expect((await unblock(buyer, owner.id)).status).toBe(204);
    expect(await source.manager.findBy(AccountBlock, { blockerId: both })).toEqual([
      expect.objectContaining({ blockerId: owner.id, blockedId: buyer.id }),
    ]);
    expectError(await send(buyer, id), 403, "INTERACTION_BLOCKED");
    expect((await unblock(owner, buyer.id)).status).toBe(204);
    expect(await source.manager.countBy(AccountBlock, { blockerId: both })).toBe(0);
    expect((await send(buyer, id)).status).toBe(201);
  });

  for (const direction of ["owner", "buyer"] as const) {
    it(`keeps history, read receipts and replay when the ${direction} blocks`, async () => {
      const { owner, buyer, listingId, id } = await pair();
      const key = randomUUID();
      const first = await send(buyer, id, key);
      expect(first.status).toBe(201);
      const before = sent.length;
      const result = direction === "owner" ? await block(owner, buyer.id) : await block(buyer, owner.id);
      expect(result.status).toBe(201);
      expectError(await open(buyer, await listing(owner)), 403, "INTERACTION_BLOCKED");
      expectError(await open(owner, await listing(buyer)), 403, "INTERACTION_BLOCKED");
      const existing = await open(buyer, listingId);
      expect(existing.status).toBe(200);
      expect(existing.body.conversation.id).toBe(id);
      expect(existing.body.conversation.canSend).toBe(false);
      for (const actor of [owner, buyer]) {
        const inbox = await api("GET", "/conversations", actor);
        expect(inbox.body.items[0].canSend).toBe(false);
        const detail = await api("GET", "/conversations/" + id, actor);
        expect(detail.body.conversation.canSend).toBe(false);
        expect(Object.keys(detail.body.conversation)).not.toContain("blockerId");
        const history = await api("GET", `/conversations/${id}/messages`, actor);
        expect(history.status).toBe(200);
        expect(history.body.items[0].id).toBe(first.body.message.id);
        expectError(await send(actor, id), 403, "INTERACTION_BLOCKED");
      }
      const replay = await send(buyer, id, key);
      expect(replay.status).toBe(201);
      expect(replay.headers["idempotency-replayed"]).toBe("true");
      expect(replay.body.message.id).toBe(first.body.message.id);
      expect((await api("GET", "/conversations/unread-count", owner)).body.total).toBe(1);
      const read = await api("POST", `/conversations/${id}/read`, owner, { seq: 1 });
      expect(read.status).toBe(200);
      expect(read.body.unreadCount).toBe(0);
      expect((await transition(owner, listingId, "REMOVE")).status).toBe(200);
      expectError(await send(buyer, id), 409, "CONVERSATION_READ_ONLY");
      expect(await source.manager.countBy(ChatMessage, { conversationId: id })).toBe(1);
      expect(sent.length).toBe(before);
    });
  }
});

async function waitingPid(observer: QueryRunner, blocker: number): Promise<number> {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const [row] = await observer.query(
      "SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND $1 = ANY(pg_blocking_pids(pid))", [blocker]);
    if (row) return row.pid;
  }
  throw new Error("Expected a PostgreSQL lock wait");
}

async function race(
  gateSql: string, gateId: string, first: () => Promise<Reply>, second: () => Promise<Reply>,
) {
  const gate = source.createQueryRunner(), observer = source.createQueryRunner();
  const requests: Promise<Reply>[] = [];
  try {
    await gate.connect();
    await observer.connect();
    await gate.startTransaction();
    const [{ pid }] = await gate.query("SELECT pg_backend_pid() AS pid");
    await gate.query(gateSql, [gateId]);
    requests.push(first());
    const firstPid = await waitingPid(observer, pid);
    requests.push(second());
    await waitingPid(observer, firstPid);
    await gate.commitTransaction();
    return await Promise.all(requests);
  } finally {
    if (gate.isTransactionActive) await gate.rollbackTransaction();
    await gate.release();
    await observer.release();
    await Promise.allSettled(requests);
  }
}

describe("PostgreSQL transaction ordering", { timeout: 60000 }, () => {
  // The buyer sorts first: block already holds that account when it waits on the owner.
  const lockOwner = 'SELECT id FROM "Account" WHERE id = $1 FOR UPDATE';

  it("holds a new send behind a block without touching seq, unread or hooks", async () => {
    const { buyer, owner, id } = await pair();
    expect((await send(owner, id)).status).toBe(201);
    const before = sent.length;
    const [blocked, message] = await race(lockOwner, owner.id, () => block(owner, buyer.id), () => send(buyer, id));
    expect(blocked.status).toBe(201);
    expectError(message, 403, "INTERACTION_BLOCKED");
    expect(await source.manager.countBy(AccountBlock, { blockerId: owner.id, blockedId: buyer.id })).toBe(1);
    expect(await source.manager.countBy(ChatMessage, { conversationId: id })).toBe(1);
    expect((await source.manager.findOneByOrFail(Conversation, { id })).lastSeq).toBe(1);
    expect((await api("GET", "/conversations/unread-count", buyer)).body.total).toBe(1);
    expect((await api("GET", "/conversations/unread-count", owner)).body.total).toBe(0);
    expect(sent.length).toBe(before);
  });

  it("commits a send holding the sender account before the waiting block", async () => {
    const { buyer, owner, id } = await pair();
    const before = sent.length;
    const [message, blocked] = await race('SELECT id FROM "Conversation" WHERE id = $1 FOR UPDATE', id,
      () => send(buyer, id), () => block(owner, buyer.id));
    expect(message.status).toBe(201);
    expect(blocked.status).toBe(201);
    expectError(await send(buyer, id), 403, "INTERACTION_BLOCKED");
    expect(await source.manager.countBy(AccountBlock, { blockerId: owner.id, blockedId: buyer.id })).toBe(1);
    expect(await source.manager.countBy(ChatMessage, { conversationId: id })).toBe(1);
    expect((await source.manager.findOneByOrFail(Conversation, { id })).lastSeq).toBe(1);
    expect(sent.slice(before)).toEqual([message.body.message.id]);
  });

  it("prevents creation on a different open listing behind the block", async () => {
    const { buyer, owner } = await pair();
    const fresh = await listing(owner);
    const [blocked, opened] = await race(lockOwner, owner.id, () => block(owner, buyer.id), () => open(buyer, fresh));
    expect(blocked.status).toBe(201);
    expectError(opened, 403, "INTERACTION_BLOCKED");
    expect(await source.manager.countBy(AccountBlock, { blockerId: owner.id, blockedId: buyer.id })).toBe(1);
    expect(await source.manager.countBy(Conversation, { listingId: fresh })).toBe(0);
    expect(await source.manager.countBy(Conversation, { ownerId: owner.id })).toBe(1);
  });

  it("serializes a report with owner removal and never accepts a removed listing on retry", async () => {
    const { buyer, owner, listingId } = await pair();
    const [reported, removed] = await Promise.all([report(buyer, "LISTING", listingId), transition(owner, listingId, "REMOVE")]);
    expect(removed.status).toBe(200);
    expect((await source.manager.findOneByOrFail(Listing, { id: listingId })).status).toBe("REMOVED");
    const rows = await source.manager.findBy(Report, { targetListingId: listingId });
    if (reported.status === 201) {
      expect(rows.map(r => r.id)).toEqual([reported.body.report.id]);
    } else {
      expectError(reported, 404, "NOT_FOUND");
      expect(rows).toHaveLength(0);
    }
    expectError(await report(buyer, "LISTING", listingId), 404, "NOT_FOUND");
  });
});

describe("moderation HTTP boundary", { timeout: 60000 }, () => {
  it("requires a valid session and active actor on every operation", async () => {
    const expired = await member(), disabled = await member();
    await source.getRepository(AuthSession).update({ accountId: expired.id }, {
      createdAt: new Date(Date.now() - 120000), expiresAt: new Date(Date.now() - 60000),
    });
    await source.getRepository(Account).update(disabled.id, { loginDisabledAt: new Date() });
    const id = randomUUID();
    const invalid = { id, token: randomUUID() };
    const routes: [Method, string, object?][] = [
      ["POST", "/reports", { targetType: "ACCOUNT", targetId: id, reason: "SPAM" }],
      ["GET", "/me/blocks"], ["PUT", "/me/blocks/" + id], ["DELETE", "/me/blocks/" + id],
    ];
    for (const [method, url, body] of routes) {
      for (const actor of [undefined, invalid]) expectError(await api(method, url, actor, body), 401, "UNAUTHENTICATED");
      expectError(await api(method, url, expired, body), 401, "SESSION_EXPIRED");
      expectError(await api(method, url, disabled, body), 403, "FORBIDDEN");
    }
  });

  it("rejects foreign fields, malformed identifiers and invalid queries", async () => {
    const a = await member();
    for (const extra of [{ reporterId: a.id }, { status: "PENDING" }, { description: "\u0000" }]) {
      expectError(await report(a, "LISTING", randomUUID(), extra), 400, "VALIDATION_ERROR");
    }
    const invalid = await api("POST", "/reports", a, { targetType: "X", targetId: "x", reason: "Y" });
    expectError(invalid, 400, "VALIDATION_ERROR");
    expect(Object.keys(invalid.body.error.fields).sort()).toEqual(["reason", "targetId", "targetType"]);
    for (const method of ["PUT", "DELETE"] as const) {
      const bad = await api(method, "/me/blocks/bad", a);
      expectError(bad, 400, "VALIDATION_ERROR");
      expect(bad.body.error.fields).toHaveProperty("accountId");
      expectError(await api(method, "/me/blocks/" + randomUUID(), a, { blockerId: a.id }), 400, "VALIDATION_ERROR");
    }
    expectError(await blocks(a, "?blockerId=" + a.id), 400, "VALIDATION_ERROR");
    expectError(await blocks(a, "?limit=51"), 400, "VALIDATION_ERROR");
  });

  it("serves all four operations, preserves other contracts and resolves references", async () => {
    const load = (name: string) => parse(readFileSync(resolve(__dirname, "../../../docs/contracts", name + ".openapi.yaml"), "utf8"));
    const response = await app.inject({ method: "GET", url: "/api/docs/openapi.json" });
    expect(response.statusCode).toBe(200);
    const served = response.json(), moderation = load("moderation");
    let count = 0;
    for (const [path, item] of Object.entries<Record<string, unknown>>(moderation.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        expect(served.paths["/api/v1" + path][method]).toEqual(operation);
        count++;
      }
    }
    expect(count).toBe(4);
    const accounts = load("accounts").components, listings = load("listings").components;
    expect(served.components.parameters).toMatchObject(listings.parameters);
    expect(served.components.headers).toMatchObject({ ...listings.headers, ...accounts.headers });
    for (const domain of ["accounts", "listings", "chat"]) {
      const existing = load(domain);
      for (const name of Object.keys(moderation.components.schemas)) {
        expect(name).toMatch(/^Moderation/);
        expect(existing.components.schemas[name]).toBeUndefined();
        expect(served.components.schemas[name]).toEqual(moderation.components.schemas[name]);
      }
      for (const [path, item] of Object.entries<Record<string, unknown>>(existing.paths)) {
        // Both contracts declare areas, but Nest serves the accounts operation.
        if (domain === "listings" && path === "/catalog/areas") continue;
        for (const [method, operation] of Object.entries(item)) {
          const actual = served.paths["/api/v1" + path]?.[method];
          if (actual) expect(actual).toEqual(operation);
        }
      }
    }
    function checkRefs(node: unknown) {
      if (!node || typeof node !== "object") return;
      for (const [key, value] of Object.entries(node)) {
        if (key === "$ref") {
          expect(value).toMatch(/^#\//);
          expect(value.slice(2).split("/").reduce((obj: any, k: string) => obj?.[k], served), value).toBeDefined();
        } else checkRefs(value);
      }
    }
    checkRefs(moderation);
    checkRefs(served);
  });
});
