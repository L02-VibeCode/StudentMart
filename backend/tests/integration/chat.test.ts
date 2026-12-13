import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DataSource, In, type QueryRunner } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { Area } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import type { ChatInteractionPolicy, MessageSentHook, SentMessage } from "../../src/modules/chat/business/chat-ports";
import { ListingMedia } from "../../src/modules/listings/business/listing-media.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

const password = "chat-qa-password-synthetic";
type Member = { id: string; email: string; token: string };
type Reply = { status: number; body: any; headers: Record<string, unknown> };

let source: DataSource;
let app: NestFastifyApplication;
const extraApps: NestFastifyApplication[] = [];
const accountIds: string[] = [];
const categoryId = randomUUID();
const areaId = randomUUID();

async function call(target: NestFastifyApplication, method: "GET" | "POST", url: string, token?: string, payload?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
  const response = await target.inject({
    method,
    url: `/api/v1${url}`,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
  return { status: response.statusCode, body: response.body ? response.json() : null, headers: response.headers };
}
const api = (method: "GET" | "POST", url: string, token?: string, payload?: unknown, headers?: Record<string, string>) => call(app, method, url, token, payload, headers);

async function member(label: string): Promise<Member> {
  const account = await new AccountsService(source.getRepository(Account)).create({
    email: `chat-${label}-${randomUUID()}@example.invalid`,
    displayName: `Chat QA ${label}`,
    password,
  });
  accountIds.push(account.id);
  const login = await api("POST", "/auth/login", undefined, { email: account.email, password });
  expect(login.status).toBe(200);
  return { id: account.id, email: account.email, token: login.body.session.token };
}

const versions = new Map<string, number>();
async function listing(owner: Member, withImage = false): Promise<string> {
  let mediaIds: string[] = [];
  if (withImage) {
    const media = await source.getRepository(ListingMedia).save(source.getRepository(ListingMedia).create({
      ownerId: owner.id, state: "STAGED", publicId: `fixture-only/${randomUUID()}`,
      url: "https://cdn.example.invalid/chat-fixture.webp", width: 3, height: 2,
      expiresAt: new Date(Date.now() + 3600000), listingId: null,
    }));
    mediaIds = [media.id];
  }
  const body = withImage
    ? { type: "SELL", price: 50000, condition: "USED_GOOD" }
    : { type: "BUY", budget: null };
  const created = await api("POST", "/listings", owner.token, {
    title: "Synthetic chat listing", description: "Synthetic chat fixture only", categoryId, areaId, mediaIds, ...body,
  }, { "idempotency-key": randomUUID() });
  expect(created.status).toBe(201);
  versions.set(created.body.listing.id, created.body.listing.version);
  return created.body.listing.id;
}
async function transition(owner: Member, listingId: string, action: "CLOSE" | "COMPLETE" | "REMOVE") {
  const response = await api("POST", `/me/listings/${listingId}/transitions`, owner.token,
    { action, expectedVersion: versions.get(listingId) }, { "idempotency-key": randomUUID() });
  expect(response.status).toBe(200);
  versions.set(listingId, response.body.listing.version);
}
const open = (who: Member, listingId: string, target = app) => call(target, "POST", "/conversations", who.token, { listingId });
const send = (who: Member, conversationId: string, text: string, key = randomUUID(), target = app) =>
  call(target, "POST", `/conversations/${conversationId}/messages`, who.token, { text }, { "idempotency-key": key });
async function conversationFor(owner: Member, initiator: Member, withImage = false) {
  const listingId = await listing(owner, withImage);
  const opened = await open(initiator, listingId);
  expect(opened.status).toBe(201);
  return { listingId, conversationId: opened.body.conversation.id as string };
}
async function waitUntilBlockedBy(observer: QueryRunner, pid: number, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const [row] = await observer.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [pid]);
    if (row.n > 0) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`No session became blocked by backend ${pid} within ${timeoutMs} ms`);
}
async function lastReadSeq(conversationId: string, accountId: string): Promise<number> {
  const [row] = await source.query('SELECT "lastReadSeq" FROM "ConversationParticipant" WHERE "conversationId" = $1 AND "accountId" = $2', [conversationId, accountId]);
  return row.lastReadSeq;
}

beforeAll(async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  source = new DataSource(databaseOptions(config));
  await source.initialize();
  app = await authApp(source);
  await source.getRepository(Area).save({ id: areaId, code: `chat-${randomUUID()}`, name: "Synthetic chat area" });
  await source.query('INSERT INTO "ListingCategory" (id, code, name) VALUES ($1, $2, $3)', [categoryId, `chat-${randomUUID()}`, "Synthetic chat category"]);
}, 60000);

afterAll(async () => {
  for (const extra of extraApps) await extra.close();
  await app?.close();
  try {
    if (accountIds.length) {
      // Conversations first: they reference listings and accounts with RESTRICT.
      await source.query('DELETE FROM "Conversation" WHERE "ownerId" = ANY($1::uuid[]) OR "initiatorId" = ANY($1::uuid[])', [accountIds]);
      await source.query('DELETE FROM "ListingImage" WHERE "listingId" IN (SELECT id FROM "Listing" WHERE "ownerId" = ANY($1::uuid[]))', [accountIds]);
      await source.query('DELETE FROM "ListingMutation" WHERE "actorId" = ANY($1::uuid[])', [accountIds]);
      await source.getRepository(ListingMedia).update({ ownerId: In(accountIds) }, { listingId: null, state: "STAGED" });
      await source.query('DELETE FROM "Listing" WHERE "ownerId" = ANY($1::uuid[])', [accountIds]);
      await source.getRepository(ListingMedia).delete({ ownerId: In(accountIds) });
      await source.getRepository(AuthSession).delete({ accountId: In(accountIds) });
      await source.getRepository(Account).delete({ id: In(accountIds) });
    }
    await source.query('DELETE FROM "ListingCategory" WHERE id = $1', [categoryId]);
    await source.getRepository(Area).delete(areaId);
  } finally {
    await source?.destroy();
  }
}, 60000);

describe("chat conversations and messages", () => {
  it("creates one conversation per listing and initiator, then returns it again", async () => {
    const owner = await member("owner1"), buyer = await member("buyer1");
    const listingId = await listing(owner, true);
    const first = await open(buyer, listingId);
    expect(first.status).toBe(201);
    expect(first.headers["cache-control"]).toBe("no-store");
    expect(first.body.conversation).toMatchObject({
      listing: { id: listingId, type: "SELL", title: "Synthetic chat listing", status: "OPEN", thumbnailUrl: "https://cdn.example.invalid/chat-fixture.webp" },
      counterpart: { id: owner.id, displayName: "Chat QA owner1", avatarUrl: null },
      myRole: "INITIATOR", lastMessage: null, unreadCount: 0, canSend: true,
    });
    expect(JSON.stringify(first.body)).not.toContain(owner.email);
    const again = await open(buyer, listingId);
    expect(again.status).toBe(200);
    expect(again.body.conversation.id).toBe(first.body.conversation.id);
    const asOwner = await api("GET", `/conversations/${first.body.conversation.id}`, owner.token);
    expect(asOwner.status).toBe(200);
    expect(asOwner.body.conversation).toMatchObject({ myRole: "OWNER", counterpart: { id: buyer.id, displayName: "Chat QA buyer1" } });
    expect(JSON.stringify(asOwner.body)).not.toContain(buyer.email);
    expect((await api("POST", "/conversations", buyer.token, { listingId, ownerId: buyer.id })).status).toBe(400);
    const bad = await api("POST", "/conversations", buyer.token, { listingId: "nope" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toHaveProperty("listingId");
  }, 60000);

  it("keeps exactly one conversation and two participants under concurrent creation", async () => {
    const owner = await member("owner2"), buyer = await member("buyer2");
    const listingId = await listing(owner);
    const results = await Promise.all(Array.from({ length: 5 }, () => open(buyer, listingId)));
    expect(results.map(r => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(results.map(r => r.body.conversation.id)).size).toBe(1);
    const [count] = await source.query('SELECT count(*)::int AS n FROM "Conversation" WHERE "listingId" = $1', [listingId]);
    expect(count.n).toBe(1);
    const [members] = await source.query('SELECT count(*)::int AS n FROM "ConversationParticipant" WHERE "conversationId" = $1', [results[0].body.conversation.id]);
    expect(members.n).toBe(2);
  }, 60000);

  it("rejects own listing, non-open listing without conversation and unknown listing", async () => {
    const owner = await member("owner3"), buyer = await member("buyer3");
    const own = await open(owner, await listing(owner));
    expect(own.status).toBe(409);
    expect(own.body.error.code).toBe("OWN_LISTING");
    for (const action of ["CLOSE", "COMPLETE"] as const) {
      const listingId = await listing(owner);
      await transition(owner, listingId, action);
      const response = await open(buyer, listingId);
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("LISTING_NOT_OPEN");
    }
    const removed = await listing(owner);
    await transition(owner, removed, "REMOVE");
    expect((await open(buyer, removed)).status).toBe(404);
    expect((await open(buyer, randomUUID())).status).toBe(404);
  }, 60000);

  it("lets an existing conversation continue after close or completion and become read-only after removal", async () => {
    const owner = await member("owner5"), buyer = await member("buyer5");
    const closed = await conversationFor(owner, buyer);
    expect((await send(buyer, closed.conversationId, "trước khi đóng")).status).toBe(201);
    await transition(owner, closed.listingId, "CLOSE");
    expect((await send(owner, closed.conversationId, "sau khi đóng")).status).toBe(201);
    const reopened = await open(buyer, closed.listingId);
    expect(reopened.status).toBe(200);
    expect(reopened.body.conversation).toMatchObject({ id: closed.conversationId, canSend: true, listing: { status: "CLOSED" } });

    const completed = await conversationFor(owner, buyer);
    await transition(owner, completed.listingId, "COMPLETE");
    expect((await send(buyer, completed.conversationId, "sau khi hoàn tất")).status).toBe(201);

    await transition(owner, closed.listingId, "REMOVE");
    const readOnly = await send(buyer, closed.conversationId, "sau khi gỡ");
    expect(readOnly.status).toBe(409);
    expect(readOnly.body.error.code).toBe("CONVERSATION_READ_ONLY");
    const history = await api("GET", `/conversations/${closed.conversationId}/messages`, buyer.token);
    expect(history.status).toBe(200);
    expect(history.body.items.map((m: { text: string }) => m.text)).toEqual(["trước khi đóng", "sau khi đóng"]);
    const detail = await api("GET", `/conversations/${closed.conversationId}`, buyer.token);
    expect(detail.body.conversation).toMatchObject({ canSend: false, listing: { status: "REMOVED" } });
    const reopenedAfterRemove = await open(buyer, closed.listingId);
    expect(reopenedAfterRemove.status).toBe(200);
    expect(reopenedAfterRemove.body.conversation.id).toBe(closed.conversationId);
    for (const { listingId, conversationId } of [closed, completed]) {
      const [counts] = await source.query(
        `SELECT (SELECT count(*)::int FROM "Conversation" WHERE "listingId" = $1) AS conversations,
                (SELECT count(*)::int FROM "ConversationParticipant" WHERE "conversationId" = $2) AS participants`,
        [listingId, conversationId]);
      expect(counts).toEqual({ conversations: 1, participants: 2 });
    }
  }, 60000);

  // Side A uses raw SQL holding the owner Account like ListingService.transition; side B is HTTP.
  for (const action of ["CLOSE", "REMOVE"] as const) {
    it(`serializes first contact behind an owner ${action} that already holds the owner account`, async () => {
      const owner = await member(`race-${action}-owner`), buyer = await member(`race-${action}-buyer`);
      const listingId = await listing(owner);
      const ownerTx = source.createQueryRunner();
      const observer = source.createQueryRunner();
      await ownerTx.connect();
      await observer.connect();
      let pending: Promise<Reply> | undefined;
      try {
        await ownerTx.startTransaction();
        const [{ pid }] = await ownerTx.query("SELECT pg_backend_pid() AS pid");
        await ownerTx.query('SELECT id FROM "Account" WHERE id = $1 FOR UPDATE', [owner.id]);
        pending = open(buyer, listingId);
        await waitUntilBlockedBy(observer, pid);
        // Old ordering: the contact already holds the listing FOR SHARE here, so NOWAIT fails with 55P03.
        await expect(ownerTx.query('SELECT id FROM "Listing" WHERE id = $1 FOR UPDATE NOWAIT', [listingId])).resolves.toHaveLength(1);
        if (action === "CLOSE") {
          await ownerTx.query(`UPDATE "Listing" SET status = 'CLOSED', version = version + 1 WHERE id = $1`, [listingId]);
        } else {
          await ownerTx.query(`UPDATE "Listing" SET status = 'REMOVED', "removalActor" = 'OWNER', "priorStatus" = status, version = version + 1 WHERE id = $1`, [listingId]);
        }
        await ownerTx.commitTransaction();
        const response = await pending;
        pending = undefined;
        expect(response.status).toBe(action === "CLOSE" ? 409 : 404);
        expect(response.body.error.code).toBe(action === "CLOSE" ? "LISTING_NOT_OPEN" : "NOT_FOUND");
        const [counts] = await source.query(
          `SELECT (SELECT count(*)::int FROM "Conversation" WHERE "listingId" = $1) AS conversations,
                  (SELECT count(*)::int FROM "ConversationParticipant" p JOIN "Conversation" c ON c.id = p."conversationId" WHERE c."listingId" = $1) AS participants`,
          [listingId]);
        expect(counts).toEqual({ conversations: 0, participants: 0 });
      } finally {
        if (ownerTx.isTransactionActive) await ownerTx.rollbackTransaction();
        await ownerTx.release();
        if (pending) await pending.catch(() => undefined);
        await observer.release();
      }
    }, 60000);
  }

  it("stamps a delayed sender after the lock so inbox order and seq never go backwards", async () => {
    const hub = await member("time-hub"), late = await member("time-late"), other = await member("time-other");
    const delayed = await conversationFor(hub, late);
    const marker = await conversationFor(hub, other);
    const lateTx = source.createQueryRunner();
    const observer = source.createQueryRunner();
    await lateTx.connect();
    await observer.connect();
    let pending: Promise<Reply> | undefined;
    try {
      await lateTx.startTransaction();
      const [{ pid }] = await lateTx.query("SELECT pg_backend_pid() AS pid");
      await lateTx.query('SELECT id FROM "Account" WHERE id = $1 FOR UPDATE', [late.id]);
      pending = send(late, delayed.conversationId, "tin đến sau");
      await waitUntilBlockedBy(observer, pid);
      const fromHub = await send(hub, delayed.conversationId, "tin của chủ");
      expect(fromHub.status).toBe(201);
      expect((await send(hub, marker.conversationId, "mốc so sánh")).status).toBe(201);
      await lateTx.commitTransaction();
      const fromLate = await pending;
      pending = undefined;
      expect(fromLate.status).toBe(201);
      expect(fromLate.body.message.seq).toBe(fromHub.body.message.seq + 1);
      expect(Date.parse(fromLate.body.message.createdAt)).toBeGreaterThanOrEqual(Date.parse(fromHub.body.message.createdAt));
      const inbox = await api("GET", "/conversations", hub.token);
      expect(inbox.body.items.map((c: { id: string }) => c.id)).toEqual([delayed.conversationId, marker.conversationId]);
      const [stamps] = await source.query(
        `SELECT c."lastMessageAt" = m."createdAt" AS "sameAsMessage", c."updatedAt" = m."createdAt" AS "sameAsUpdated",
                m."createdAt" > (SELECT "lastMessageAt" FROM "Conversation" WHERE id = $2) AS "afterMarker"
         FROM "Conversation" c JOIN "ChatMessage" m ON m."conversationId" = c.id AND m.seq = c."lastSeq" WHERE c.id = $1`,
        [delayed.conversationId, marker.conversationId]);
      expect(stamps).toEqual({ sameAsMessage: true, sameAsUpdated: true, afterMarker: true });
    } finally {
      if (lateTx.isTransactionActive) await lateTx.rollbackTransaction();
      await lateTx.release();
      if (pending) await pending.catch(() => undefined);
      await observer.release();
    }
  }, 60000);

  it("lets two members contact each other's listings at the same time", async () => {
    const first = await member("mutual-a"), second = await member("mutual-b");
    const firstListing = await listing(first), secondListing = await listing(second);
    for (let round = 0; round < 3; round++) {
      await source.query('DELETE FROM "Conversation" WHERE "listingId" = ANY($1::uuid[])', [[firstListing, secondListing]]);
      const [a, b] = await Promise.all([open(first, secondListing), open(second, firstListing)]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(a.body.conversation.id).not.toBe(b.body.conversation.id);
      const [counts] = await source.query(
        `SELECT count(DISTINCT c.id)::int AS conversations, count(p.*)::int AS participants
         FROM "Conversation" c JOIN "ConversationParticipant" p ON p."conversationId" = c.id WHERE c."listingId" = ANY($1::uuid[])`,
        [[firstListing, secondListing]]);
      expect(counts).toEqual({ conversations: 2, participants: 4 });
    }
  }, 60000);

  it("forbids non-members, administrators and malformed ids without leaking a 500", async () => {
    const owner = await member("owner6"), buyer = await member("buyer6"), outsider = await member("outsider6"), admin = await member("admin6");
    await source.query(`UPDATE "Account" SET role = 'ADMIN' WHERE id = $1`, [admin.id]);
    const { conversationId } = await conversationFor(owner, buyer);
    expect((await send(buyer, conversationId, "riêng tư")).status).toBe(201);
    for (const who of [outsider, admin]) {
      const responses = [
        await api("GET", `/conversations/${conversationId}`, who.token),
        await api("GET", `/conversations/${conversationId}/messages`, who.token),
        await send(who, conversationId, "chen ngang"),
        await api("POST", `/conversations/${conversationId}/read`, who.token, { seq: 1 }),
      ];
      for (const response of responses) {
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe("FORBIDDEN");
      }
    }
    for (const id of ["not-a-uuid", "1'; DROP TABLE x;--", randomUUID()]) {
      const response = await api("GET", `/conversations/${encodeURIComponent(id)}/messages`, buyer.token);
      expect(response.status).toBe(403);
    }
    expect((await api("GET", `/conversations/${conversationId}`)).status).toBe(401);
    const [count] = await source.query('SELECT count(*)::int AS n FROM "ChatMessage" WHERE "conversationId" = $1', [conversationId]);
    expect(count.n).toBe(1);
  }, 60000);

  it("replays a repeated key, rejects a reused key with new text and keeps seq gapless under concurrency", async () => {
    const owner = await member("owner7"), buyer = await member("buyer7");
    const { conversationId } = await conversationFor(owner, buyer);
    const key = randomUUID();
    const first = await send(buyer, conversationId, "  giữ cho mình nhé  ", key);
    expect(first.status).toBe(201);
    expect(first.headers["idempotency-replayed"]).toBe("false");
    expect(first.headers["cache-control"]).toBe("no-store");
    expect(first.body.message).toMatchObject({ seq: 1, senderId: buyer.id, text: "giữ cho mình nhé", clientMessageId: key, conversationId });
    const replay = await send(buyer, conversationId, "giữ cho mình nhé", key);
    expect(replay.status).toBe(201);
    expect(replay.headers["idempotency-replayed"]).toBe("true");
    expect(replay.body.message).toEqual(first.body.message);
    const conflict = await send(buyer, conversationId, "nội dung khác", key);
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("IDEMPOTENCY_CONFLICT");
    expect(conflict.body.error.message).toBe("Idempotency-Key này đã được dùng cho nội dung khác.");
    const missingKey = await call(app, "POST", `/conversations/${conversationId}/messages`, buyer.token, { text: "thiếu key" });
    expect(missingKey.status).toBe(400);
    const tooLong = await send(buyer, conversationId, "x".repeat(2001));
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.fields).toHaveProperty("text");

    const burst = await Promise.all(Array.from({ length: 10 }, (_, i) => send(i % 2 ? owner : buyer, conversationId, `tin ${i}`)));
    expect(burst.every(r => r.status === 201)).toBe(true);
    expect(burst.map(r => r.body.message.seq).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    const sameKey = randomUUID();
    const triple = await Promise.all(Array.from({ length: 3 }, () => send(owner, conversationId, "trùng key", sameKey)));
    expect(triple.every(r => r.status === 201)).toBe(true);
    expect(new Set(triple.map(r => r.body.message.id)).size).toBe(1);
    expect(triple.map(r => r.headers["idempotency-replayed"]).sort()).toEqual(["false", "true", "true"]);
    const [rows] = await source.query('SELECT count(*)::int AS n, max(seq) AS max, count(DISTINCT seq)::int AS distinct FROM "ChatMessage" WHERE "conversationId" = $1', [conversationId]);
    expect(rows).toEqual({ n: 12, max: 12, distinct: 12 });
    const [conversation] = await source.query('SELECT "lastSeq" FROM "Conversation" WHERE id = $1', [conversationId]);
    expect(conversation.lastSeq).toBe(12);

    const other = await conversationFor(owner, buyer);
    const shared = randomUUID();
    const inFirst = await send(buyer, conversationId, "cùng key", shared);
    const inSecond = await send(buyer, other.conversationId, "cùng key", shared);
    expect([inFirst.status, inSecond.status]).toEqual([201, 201]);
    expect([inFirst.headers["idempotency-replayed"], inSecond.headers["idempotency-replayed"]]).toEqual(["false", "false"]);
    expect(inFirst.body.message.id).not.toBe(inSecond.body.message.id);
    expect([inFirst.body.message.conversationId, inSecond.body.message.conversationId]).toEqual([conversationId, other.conversationId]);
  }, 60000);

  it("rejects NUL in message text as a validation error without consuming a seq", async () => {
    const owner = await member("owner-nul"), buyer = await member("buyer-nul");
    const { conversationId } = await conversationFor(owner, buyer);
    expect((await send(buyer, conversationId, "trước")).body.message.seq).toBe(1);
    for (const text of ["\u0000", "a\u0000b"]) {
      const key = randomUUID();
      const rejected = await send(buyer, conversationId, text, key);
      expect(rejected.status).toBe(400);
      expect(rejected.body.error.code).toBe("VALIDATION_ERROR");
      expect(rejected.body.error.fields).toHaveProperty("text");
      const [stored] = await source.query('SELECT count(*)::int AS n FROM "ChatMessage" WHERE "clientMessageId" = $1', [key]);
      expect(stored.n).toBe(0);
    }
    const [conversation] = await source.query('SELECT "lastSeq" FROM "Conversation" WHERE id = $1', [conversationId]);
    expect(conversation.lastSeq).toBe(1);
    const multiline = await send(buyer, conversationId, "  dòng 1\ndòng 2  ");
    expect(multiline.status).toBe(201);
    expect(multiline.body.message).toMatchObject({ seq: 2, text: "dòng 1\ndòng 2" });
  }, 60000);

  it("pages messages oldest to newest with before and after seq cursors", async () => {
    const owner = await member("owner8"), buyer = await member("buyer8");
    const { conversationId } = await conversationFor(owner, buyer);
    for (let i = 1; i <= 25; i++) expect((await send(buyer, conversationId, `m${i}`)).status).toBe(201);
    const page = async (query: string) => {
      const response = await api("GET", `/conversations/${conversationId}/messages?${query}`, owner.token);
      expect(response.status).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      return { seqs: response.body.items.map((m: { seq: number }) => m.seq), nextCursor: response.body.nextCursor };
    };
    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
    expect(await page("limit=10")).toEqual({ seqs: range(16, 25), nextCursor: "16" });
    expect(await page("limit=10&before=16")).toEqual({ seqs: range(6, 15), nextCursor: "6" });
    expect(await page("limit=10&before=6")).toEqual({ seqs: range(1, 5), nextCursor: null });
    expect(await page("limit=10&after=20")).toEqual({ seqs: range(21, 25), nextCursor: null });
    expect(await page("limit=10&after=0")).toEqual({ seqs: range(1, 10), nextCursor: "10" });
    expect(await page("after=25")).toEqual({ seqs: [], nextCursor: null });
    expect((await page("")).seqs).toEqual(range(6, 25));
    const both = await api("GET", `/conversations/${conversationId}/messages?before=5&after=1`, owner.token);
    expect(both.status).toBe(400);
    expect(both.body.error.code).toBe("VALIDATION_ERROR");
    expect((await api("GET", `/conversations/${conversationId}/messages?limit=51`, owner.token)).status).toBe(400);
  }, 60000);

  it("counts unread with lastSeq minus lastReadSeq, clamps and never moves the read position back", async () => {
    const owner = await member("owner9"), buyer = await member("buyer9");
    const { conversationId } = await conversationFor(owner, buyer);
    for (const text of ["một", "hai", "ba"]) await send(buyer, conversationId, text);
    const inbox = await api("GET", "/conversations", owner.token);
    expect(inbox.body.items).toHaveLength(1);
    expect(inbox.body.items[0]).toMatchObject({ id: conversationId, unreadCount: 3, lastMessage: { seq: 3, senderId: buyer.id, text: "ba" } });
    expect((await api("GET", "/conversations/unread-count", owner.token)).body).toEqual({ total: 3 });
    expect((await api("GET", "/conversations/unread-count", buyer.token)).body).toEqual({ total: 0 });

    const markRead = (who: Member, seq: number) => api("POST", `/conversations/${conversationId}/read`, who.token, { seq });
    const partial = await markRead(owner, 2);
    expect(partial.status).toBe(200);
    expect(partial.headers["cache-control"]).toBe("no-store");
    expect(partial.body).toEqual({ unreadCount: 1 });
    expect((await markRead(owner, 999)).body).toEqual({ unreadCount: 0 });
    expect(await lastReadSeq(conversationId, owner.id)).toBe(3);
    expect((await markRead(owner, 1)).body).toEqual({ unreadCount: 0 });
    expect(await lastReadSeq(conversationId, owner.id)).toBe(3);
    const badSeq = await api("POST", `/conversations/${conversationId}/read`, owner.token, { seq: -1 });
    expect(badSeq.status).toBe(400);
    expect(badSeq.body.error.fields).toHaveProperty("seq");

    await send(buyer, conversationId, "bốn");
    await send(buyer, conversationId, "năm");
    expect((await api("GET", `/conversations/${conversationId}`, owner.token)).body.conversation.unreadCount).toBe(2);
    await send(owner, conversationId, "trả lời");
    expect((await api("GET", `/conversations/${conversationId}`, owner.token)).body.conversation.unreadCount).toBe(0);
    expect((await api("GET", `/conversations/${conversationId}`, buyer.token)).body.conversation.unreadCount).toBe(1);

    const compare = await source.query(
      `SELECT p."accountId", c."lastSeq" - p."lastReadSeq" AS formula,
         (SELECT count(*)::int FROM "ChatMessage" m WHERE m."conversationId" = c.id AND m.seq > p."lastReadSeq" AND m."senderId" <> p."accountId") AS counted
       FROM "ConversationParticipant" p JOIN "Conversation" c ON c.id = p."conversationId" WHERE c.id = $1`, [conversationId]);
    expect(compare).toHaveLength(2);
    for (const row of compare) expect(row.formula).toBe(row.counted);
  }, 60000);

  it("lists only conversations with messages, newest first, with a caller-bound cursor", async () => {
    const owner = await member("owner10"), buyer = await member("buyer10"), stranger = await member("stranger10");
    const empty = await conversationFor(owner, buyer);
    const second = await conversationFor(owner, buyer);
    const third = await conversationFor(owner, buyer);
    await send(buyer, second.conversationId, "cũ nhất");
    await send(buyer, third.conversationId, "giữa");
    await send(owner, second.conversationId, "mới nhất");
    for (const who of [owner, buyer]) {
      const inbox = await api("GET", "/conversations", who.token);
      expect(inbox.status).toBe(200);
      expect(inbox.headers["cache-control"]).toBe("no-store");
      expect(inbox.body.items.map((c: { id: string }) => c.id)).toEqual([second.conversationId, third.conversationId]);
      expect(inbox.body.nextCursor).toBeNull();
      expect(JSON.stringify(inbox.body)).not.toMatch(/@example\.invalid|email|password|loginDisabledAt/);
    }
    expect((await api("GET", `/conversations/${empty.conversationId}`, buyer.token)).body.conversation.lastMessage).toBeNull();
    const first = await api("GET", "/conversations?limit=1", buyer.token);
    expect(first.body.items.map((c: { id: string }) => c.id)).toEqual([second.conversationId]);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const next = await api("GET", `/conversations?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`, buyer.token);
    expect(next.body.items.map((c: { id: string }) => c.id)).toEqual([third.conversationId]);
    expect(next.body.nextCursor).toBeNull();
    const foreign = await api("GET", `/conversations?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`, stranger.token);
    expect(foreign.status).toBe(400);
    expect(foreign.body.error.code).toBe("INVALID_CURSOR");
    expect(foreign.body.error.message).toBe("Con trỏ phân trang không hợp lệ. Hãy tải lại từ trang đầu.");
    expect((await api("GET", `/conversations?cursor=${encodeURIComponent(first.body.nextCursor + "x")}`, buyer.token)).status).toBe(400);
    const unread = await api("GET", "/conversations/unread-count", buyer.token);
    expect(unread.status).toBe(200);
    expect(unread.headers["cache-control"]).toBe("no-store");
    expect(unread.body).toEqual({ total: 1 });
    expect((await api("GET", "/conversations")).status).toBe(401);
  }, 60000);

  it("blocks restricted actors and accounts whose counterpart can no longer log in", async () => {
    const owner = await member("owner11"), buyer = await member("buyer11"), latecomer = await member("late11");
    const existing = await conversationFor(owner, buyer);
    const other = await listing(owner);
    await source.query('UPDATE "Account" SET login_disabled_at = now() WHERE id = $1', [owner.id]);
    const blockedSend = await send(buyer, existing.conversationId, "còn đó không?");
    expect(blockedSend.status).toBe(403);
    expect(blockedSend.body.error.code).toBe("INTERACTION_BLOCKED");
    const blockedOpen = await open(latecomer, other);
    expect(blockedOpen.status).toBe(403);
    expect(blockedOpen.body.error.code).toBe("INTERACTION_BLOCKED");
    const detail = await api("GET", `/conversations/${existing.conversationId}`, buyer.token);
    expect(detail.body.conversation.canSend).toBe(false);
    for (const url of ["/conversations", "/conversations/unread-count"]) {
      const ownerCall = await api("GET", url, owner.token);
      expect(ownerCall.status).toBe(403);
      expect(ownerCall.body.error.code).toBe("FORBIDDEN");
      expect(ownerCall.headers["cache-control"]).toBe("no-store");
    }
  }, 60000);

  it("routes through the interaction policy and message hooks ports", async () => {
    const owner = await member("owner12"), buyer = await member("buyer12");
    const existing = await conversationFor(owner, buyer);
    const fresh = await listing(owner);
    const deny: ChatInteractionPolicy = { canInteract: async () => false };
    const blocked = await authApp(source, [], undefined, undefined, { policy: deny });
    extraApps.push(blocked);
    const openBlocked = await open(buyer, fresh, blocked);
    expect(openBlocked.status).toBe(403);
    expect(openBlocked.body.error.code).toBe("INTERACTION_BLOCKED");
    const sendBlocked = await send(buyer, existing.conversationId, "bị chặn", randomUUID(), blocked);
    expect(sendBlocked.status).toBe(403);
    expect(sendBlocked.body.error.code).toBe("INTERACTION_BLOCKED");

    const seen: SentMessage[] = [];
    let fail = false;
    const hook: MessageSentHook = {
      async onMessageSent(em, message) {
        if (fail) throw new Error("synthetic hook failure");
        const [row] = await em.query('SELECT count(*)::int AS n FROM "ChatMessage" WHERE id = $1', [message.id]);
        expect(row.n).toBe(1);
        seen.push(message);
      },
    };
    const hooked = await authApp(source, [], undefined, undefined, { messageHooks: [hook] });
    extraApps.push(hooked);
    const key = randomUUID();
    const sent = await send(buyer, existing.conversationId, "có hook", key, hooked);
    expect(sent.status).toBe(201);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      id: sent.body.message.id, conversationId: existing.conversationId, seq: 1,
      senderId: buyer.id, recipientId: owner.id, listingId: existing.listingId,
    });
    expect(seen[0]).not.toHaveProperty("text");
    expect((await send(buyer, existing.conversationId, "có hook", key, hooked)).headers["idempotency-replayed"]).toBe("true");
    expect(seen).toHaveLength(1);

    fail = true;
    const failingKey = randomUUID();
    const failed = await send(buyer, existing.conversationId, "hook lỗi", failingKey, hooked);
    expect(failed.status).toBe(500);
    const [stored] = await source.query('SELECT count(*)::int AS n FROM "ChatMessage" WHERE "clientMessageId" = $1', [failingKey]);
    expect(stored.n).toBe(0);
    const [conversation] = await source.query('SELECT "lastSeq" FROM "Conversation" WHERE id = $1', [existing.conversationId]);
    expect(conversation.lastSeq).toBe(1);
  }, 60000);

  it("serves the chat contract on Swagger without overriding accounts or listings schemas", async () => {
    const contract = (file: string) => parse(readFileSync(resolve(__dirname, "../../../docs/contracts", file), "utf8"));
    const [accounts, listings, chat] = ["accounts.openapi.yaml", "listings.openapi.yaml", "chat.openapi.yaml"].map(contract);
    const response = await app.inject({ method: "GET", url: "/api/docs/openapi.json" });
    expect(response.statusCode).toBe(200);
    const served = response.json();
    let operations = 0;
    for (const [route, item] of Object.entries<Record<string, unknown>>(chat.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        expect(served.paths[`/api/v1${route}`][method]).toEqual(operation);
        operations++;
      }
    }
    expect(operations).toBe(7);
    expect(Object.keys(chat.paths)).toHaveLength(5);
    const merged = { ...accounts.components.schemas, ...listings.components.schemas, ...chat.components.schemas };
    for (const [name, schema] of Object.entries(merged)) expect(served.components.schemas[name], name).toEqual(schema);
    for (const name of Object.keys(chat.components.schemas)) {
      expect(accounts.components.schemas[name], name).toBeUndefined();
      expect(listings.components.schemas[name], name).toBeUndefined();
    }
  }, 60000);

  it("exposes clientMessageId only on the caller's own messages", async () => {
    const owner = await member("owner13"), buyer = await member("buyer13");
    const { conversationId } = await conversationFor(owner, buyer);
    const buyerKey = randomUUID(), ownerKey = randomUUID();
    await send(buyer, conversationId, "từ người mua", buyerKey);
    await send(owner, conversationId, "từ chủ tin", ownerKey);
    const asBuyer = await api("GET", `/conversations/${conversationId}/messages`, buyer.token);
    expect(asBuyer.body.items.map((m: { clientMessageId: string | null }) => m.clientMessageId)).toEqual([buyerKey, null]);
    const asOwner = await api("GET", `/conversations/${conversationId}/messages`, owner.token);
    expect(asOwner.body.items.map((m: { clientMessageId: string | null }) => m.clientMessageId)).toEqual([null, ownerKey]);
  }, 60000);
});
