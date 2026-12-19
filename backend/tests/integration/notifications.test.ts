import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DataSource, In, type QueryRunner } from "typeorm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { parse } from "yaml";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { Area } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { NewMessageNotificationHook } from "../../src/modules/notifications/business/new-message-notification-hook";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

type Member = { id: string; token: string };
const accountIds: string[] = [];
const areaId = randomUUID(), categoryId = randomUUID();
const privateText = randomUUID();
let source: DataSource;
let app: NestFastifyApplication;

async function request(method: "GET" | "POST", path: string, who?: Member, payload?: object, key?: string, target = app) {
  const response = await target.inject({
    method, url: `/api/v1${path}`,
    headers: {
      ...(who ? { authorization: `Bearer ${who.token}` } : {}),
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(payload === undefined ? {} : { payload }),
  });
  const body = response.json();
  if (path.startsWith("/notifications")) {
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.includes(privateText)).toBe(false);
    expect(response.body.includes("@example.invalid")).toBe(false);
    if (response.statusCode >= 400) {
      expect(body.error).toMatchObject({ code: expect.any(String), message: expect.any(String), requestId: expect.any(String) });
    }
  }
  return { status: response.statusCode, body };
}

async function member(): Promise<Member> {
  const password = randomUUID() + "Ab1!";
  const account = await new AccountsService(source.getRepository(Account)).create({
    email: `notification-${randomUUID()}@example.invalid`, displayName: "Notification QA", password,
  });
  accountIds.push(account.id);
  const login = await request("POST", "/auth/login", undefined, { email: account.email, password });
  expect(login.status).toBe(200);
  return { id: account.id, token: login.body.session.token };
}

async function conversation(owner: Member, sender: Member) {
  const created = await request("POST", "/listings", owner, {
    type: "BUY", title: "Notification listing", description: "Test listing for notifications",
    categoryId, areaId, mediaIds: [], budget: null,
  }, randomUUID());
  expect(created.status).toBe(201);
  const listingId: string = created.body.listing.id;
  const opened = await request("POST", "/conversations", sender, { listingId });
  expect(opened.status).toBe(201);
  return { listingId, id: opened.body.conversation.id as string };
}

async function pair() {
  const a = await member(), b = await member();
  return { a, b, chat: await conversation(a, b) };
}

const send = (who: Member, id: string, key = randomUUID(), target = app) =>
  request("POST", `/conversations/${id}/messages`, who, { text: privateText }, key, target);
const read = (who: Member, id: string) => request("POST", `/notifications/${id}/read`, who);
const readAll = (who: Member, payload = {}) => request("POST", "/notifications/read-all", who, payload);
async function list(who: Member, query = "") {
  const result = await request("GET", "/notifications" + query, who);
  expect(result.status).toBe(200);
  return result.body;
}
async function count(who: Member, total: number) {
  expect(await request("GET", "/notifications/unread-count", who)).toEqual({
    status: 200, body: { total, byCategory: { MESSAGE: total, LISTING: 0, ACCOUNT: 0 } },
  });
}

beforeAll(async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  source = await new DataSource(databaseOptions(config)).initialize();
  app = await authApp(source);
  await source.getRepository(Area).save({ id: areaId, code: `nt-${randomUUID()}`, name: "Notification area" });
  await source.query('INSERT INTO "ListingCategory" (id, code, name) VALUES ($1, $2, $3)', [categoryId, `nt-${randomUUID()}`, "Notification category"]);
}, 60000);

afterAll(async () => {
  await app?.close();
  if (!source?.isInitialized) return;
  try {
    if (accountIds.length) {
      await source.query('DELETE FROM "Conversation" WHERE "ownerId" = ANY($1::uuid[])', [accountIds]);
      await source.query('DELETE FROM "ListingMutation" WHERE "actorId" = ANY($1::uuid[])', [accountIds]);
      await source.query('DELETE FROM "Listing" WHERE "ownerId" = ANY($1::uuid[])', [accountIds]);
      await source.getRepository(AuthSession).delete({ accountId: In(accountIds) });
      await source.getRepository(Account).delete({ id: In(accountIds) });
    }
    await source.query('DELETE FROM "ListingCategory" WHERE id = $1', [categoryId]);
    await source.getRepository(Area).delete(areaId);
  } finally {
    await source.destroy();
  }
}, 60000);

it("creates one private notification per fresh message and joins current display data", async () => {
  const { a, b, chat } = await pair();
  const key = randomUUID();
  const messages = [await send(b, chat.id, key), await send(b, chat.id), await send(b, chat.id)];
  expect(messages.map(r => r.status)).toEqual([201, 201, 201]);
  const replay = await send(b, chat.id, key);
  expect(replay.status).toBe(201);
  expect(replay.body.message.id).toBe(messages[0].body.message.id);
  await source.query('UPDATE "Account" SET display_name = $1 WHERE id = $2', ["Renamed sender", b.id]);
  await source.query('UPDATE "Listing" SET title = $1 WHERE id = $2', ["Renamed listing", chat.listingId]);
  const page = await list(a);
  expect(page.items).toEqual(messages.reverse().map(({ body: { message } }) => ({
    id: expect.any(String), type: "NEW_MESSAGE", category: "MESSAGE", read: false, readAt: null,
    createdAt: message.createdAt, conversation: { id: chat.id }, message: { id: message.id, seq: message.seq },
    actor: { id: b.id, displayName: "Renamed sender", avatarUrl: null },
    listing: { id: chat.listingId, title: "Renamed listing", thumbnailUrl: null },
  })));
  expect(page.nextCursor).toBeNull();
  await count(a, 3);
  await count(b, 0);
  expect(await list(b)).toEqual({ items: [], nextCursor: null });
}, 60000);

it("rolls back an inserted notification, message and sequence and skips denied sends", async () => {
  const { a, b, chat } = await pair();
  let inserted = false;
  const failing = await authApp(source, [], undefined, undefined, {
    messageHooks: [new NewMessageNotificationHook(), {
      async onMessageSent(em, message) {
        const rows = await em.query('SELECT id FROM "Notification" WHERE "messageId" = $1', [message.id]);
        inserted = rows.length === 1;
        throw new Error("Test rollback");
      },
    }],
  });
  try {
    expect((await send(b, chat.id, randomUUID(), failing)).status).toBe(500);
    expect(inserted).toBe(true);
  } finally { await failing.close(); }
  const denied = await authApp(source, [], undefined, undefined, { policy: { canInteract: async () => false } });
  try {
    expect((await send(b, chat.id, randomUUID(), denied)).status).toBe(403);
  } finally { await denied.close(); }
  const [row] = await source.query(
    `SELECT "lastSeq",
       (SELECT count(*)::int FROM "ChatMessage" WHERE "conversationId" = $1) AS messages,
       (SELECT count(*)::int FROM "Notification" WHERE "conversationId" = $1) AS notifications
     FROM "Conversation" WHERE id = $1`, [chat.id]);
  expect(row).toEqual({ lastSeq: 0, messages: 0, notifications: 0 });
  await count(a, 0);
}, 60000);

it("scopes all operations to the recipient and removes access after cascade", async () => {
  const { a, b, chat } = await pair();
  const admin = await member();
  await source.query(`UPDATE "Account" SET role = 'ADMIN' WHERE id = $1`, [admin.id]);
  expect((await send(b, chat.id)).status).toBe(201);
  const id = (await list(a)).items[0].id;
  for (const other of [admin, b]) {
    expect(await read(other, id)).toMatchObject({ status: 404, body: { error: { code: "NOT_FOUND" } } });
    expect(await readAll(other)).toEqual({ status: 200, body: { updated: 0 } });
    await count(other, 0);
    expect((await list(other)).items).toEqual([]);
  }
  expect((await read(a, randomUUID())).status).toBe(404);
  expect(await read(a, "bad")).toMatchObject({ status: 400, body: { error: { fields: { notificationId: expect.any(String) } } } });
  expect((await request("GET", `/notifications?recipientId=${a.id}`, b)).status).toBe(400);
  expect((await readAll(b, { recipientId: a.id })).status).toBe(400);
  expect((await request("POST", `/notifications/${id}/read`, a, { recipientId: a.id })).status).toBe(400);
  await count(a, 1);
  await source.query('DELETE FROM "Conversation" WHERE id = $1', [chat.id]);
  expect(await source.query('SELECT id FROM "Notification" WHERE id = $1', [id])).toEqual([]);
  expect(await list(a)).toEqual({ items: [], nextCursor: null });
  await count(a, 0);
  expect(await readAll(a)).toEqual({ status: 200, body: { updated: 0 } });
  expect((await read(a, id)).status).toBe(404);
}, 60000);

it("uses microseconds and id as cursor boundaries and binds both filters and actor", async () => {
  const { a, b, chat } = await pair();
  for (let i = 0; i < 4; i++) expect((await send(b, chat.id)).status).toBe(201);
  await source.query(
    `UPDATE "Notification" SET "createdAt" = '2026-12-12 06:00:00+00'::timestamptz
     + LEAST(seq, 3) * interval '1 microsecond' WHERE "conversationId" = $1`, [chat.id]);
  const filter = "?category=MESSAGE&unreadOnly=true&limit=1";
  const page = await list(a, filter);
  const cursor = page.nextCursor;
  expect(cursor).toEqual(expect.any(String));
  for (const [who, query] of [
    [a, filter + "&cursor=" + cursor + "x"], [b, filter + "&cursor=" + cursor],
    [a, "?category=LISTING&unreadOnly=true&cursor=" + cursor],
    [a, "?category=MESSAGE&unreadOnly=false&cursor=" + cursor],
  ] as const) {
    expect(await request("GET", "/notifications" + query, who)).toMatchObject({
      status: 400, body: { error: { code: "INVALID_CURSOR" } },
    });
  }
  const items = [...page.items];
  let next = cursor;
  for (let i = 1; i < 4; i++) {
    const result = await list(a, filter + "&cursor=" + next);
    items.push(...result.items);
    next = result.nextCursor;
  }
  expect(next).toBeNull();
  expect(items).toEqual((await list(a)).items);
  expect(new Set(items.map(n => n.id)).size).toBe(4);
  expect(items[0].id > items[1].id).toBe(true);
  expect(items.slice(0, 2).map(n => n.message.seq).sort()).toEqual([3, 4]);
  expect(items.slice(2).map(n => n.message.seq)).toEqual([2, 1]);
  for (const category of ["LISTING", "ACCOUNT"]) {
    expect((await list(a, "?category=" + category)).items).toEqual([]);
  }
}, 60000);

it("preserves first read time, filters counts and keeps chat and bell independent", async () => {
  const { a, b, chat } = await pair();
  for (let i = 0; i < 3; i++) expect((await send(b, chat.id)).status).toBe(201);
  const [first] = (await list(a)).items;
  const marked = await read(a, first.id.toUpperCase());
  expect(marked).toEqual({ status: 200, body: { notification: { ...first, read: true, readAt: expect.any(String) } } });
  expect(await read(a, first.id)).toEqual(marked);
  expect((await list(a, "?unreadOnly=false")).items).toHaveLength(3);
  const unread = (await list(a, "?unreadOnly=true")).items;
  expect(unread).toHaveLength(2);
  expect(unread.every((n: { read: boolean }) => !n.read)).toBe(true);
  await count(a, unread.length);
  expect((await request("GET", "/conversations/unread-count", a)).body.total).toBe(3);
  expect((await request("POST", `/conversations/${chat.id}/read`, a, { seq: 3 })).body.unreadCount).toBe(0);
  await count(a, 2);
  expect(await readAll(a, { category: "ACCOUNT" })).toEqual({ status: 200, body: { updated: 0 } });
  expect(await readAll(a, { category: "MESSAGE" })).toEqual({ status: 200, body: { updated: 2 } });
  expect(await readAll(a)).toEqual({ status: 200, body: { updated: 0 } });
  await count(a, 0);
  expect(await read(a, first.id)).toEqual(marked);
  expect((await send(b, chat.id)).status).toBe(201);
  expect(await readAll(a)).toEqual({ status: 200, body: { updated: 1 } });
  expect((await request("GET", "/conversations/unread-count", a)).body.total).toBe(1);
}, 60000);

it("requires a valid unrestricted session on every operation", async () => {
  const disabled = await member();
  await source.query('UPDATE "Account" SET login_disabled_at = now() WHERE id = $1', [disabled.id]);
  for (const [who, status] of [[undefined, 401], [{ ...disabled, token: randomUUID() }, 401], [disabled, 403]] as const) {
    for (const [method, path, body] of [
      ["GET", "/notifications"], ["GET", "/notifications/unread-count"],
      ["POST", `/notifications/${randomUUID()}/read`], ["POST", "/notifications/read-all", {}],
    ] as const) {
      const result = await request(method, path, who, body);
      expect(result.status).toBe(status);
      expect(result.body.error.code).toBe(status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN");
    }
  }
}, 60000);

it("serves the four YAML operations with no schema collisions", async () => {
  const contract = (name: string) => parse(readFileSync(resolve(__dirname, `../../../docs/contracts/${name}.openapi.yaml`), "utf8"));
  const notifications = contract("notifications");
  const response = await app.inject({ method: "GET", url: "/api/docs/openapi.json" });
  expect(response.statusCode).toBe(200);
  const served = response.json();
  const operations = Object.entries(notifications.paths);
  expect(operations).toHaveLength(4);
  for (const [path, definition] of operations) expect(served.paths["/api/v1" + path]).toEqual(definition);
  expect(notifications.paths["/notifications/{notificationId}/read"].post.parameters[0].name).toBe("notificationId");
  for (const [name, schema] of Object.entries(notifications.components.schemas)) {
    expect(name).toMatch(/^Notification/);
    expect(served.components.schemas[name]).toEqual(schema);
  }
  const baseline = {
    ...contract("accounts").components.schemas,
    ...contract("listings").components.schemas,
    ...contract("chat").components.schemas,
  };
  for (const [name, schema] of Object.entries(baseline)) {
    expect(notifications.components.schemas[name]).toBeUndefined();
    expect(served.components.schemas[name]).toEqual(schema);
  }
}, 60000);

async function waitForWaiter(observer: QueryRunner, blocker: number) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const [waiter] = await observer.query(
      "SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND $1 = ANY(pg_blocking_pids(pid))",
      [blocker]);
    if (waiter) return waiter.pid as number;
  }
  throw new Error("Expected a blocked transaction");
}

type Operation = () => ReturnType<typeof request>;

async function overlap(lockSql: string, params: string[], first: Operation, second: Operation, order: "wait" | "finish") {
  const locker = source.createQueryRunner();
  const observer = source.createQueryRunner();
  const pending: ReturnType<Operation>[] = [];
  let timeout: NodeJS.Timeout | undefined;
  try {
    await locker.startTransaction();
    const [{ pid }] = await locker.query("SELECT pg_backend_pid() AS pid");
    await locker.query(lockSql, params);
    pending.push(first());
    const firstPid = await waitForWaiter(observer, pid);
    pending.push(second());
    if (order === "wait") {
      await waitForWaiter(observer, firstPid);
    } else {
      await Promise.race([pending[1], new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Second request should finish while the first holds locks")), 10000);
      })]);
    }
    await locker.rollbackTransaction();
    return await Promise.all(pending);
  } finally {
    clearTimeout(timeout);
    if (locker.isTransactionActive) await locker.rollbackTransaction();
    await Promise.allSettled(pending);
    await observer.release();
    await locker.release();
  }
}

const lockConversation = 'SELECT id FROM "Conversation" WHERE id = $1 FOR UPDATE';
const lockNotification = 'SELECT id FROM "Notification" WHERE "recipientId" = $1 ORDER BY id LIMIT 1 FOR UPDATE';

it("lets the reverse send finish while the first sender holds its account in another conversation", async () => {
  const { a, b, chat } = await pair();
  const other = await conversation(b, a);
  const [forward, reverse] = await overlap(lockConversation, [chat.id],
    () => send(b, chat.id), () => send(a, other.id), "finish");
  expect([forward.status, reverse.status]).toEqual([201, 201]);
  for (const [recipient, sent] of [[a, forward], [b, reverse]] as const) {
    const message = sent.body.message;
    expect((await list(recipient)).items).toMatchObject([{
      message: { id: message.id, seq: 1 }, conversation: { id: message.conversationId },
    }]);
    await count(recipient, 1);
  }
}, 60000);

it("serializes opposing sends in the same conversation without a lock cycle", async () => {
  const { a, b, chat } = await pair();
  const [forward, reverse] = await overlap(lockConversation, [chat.id],
    () => send(b, chat.id), () => send(a, chat.id), "wait");
  expect([forward.status, reverse.status]).toEqual([201, 201]);
  expect((await list(a)).items).toMatchObject([{ message: { id: forward.body.message.id, seq: 1 } }]);
  expect((await list(b)).items).toMatchObject([{ message: { id: reverse.body.message.id, seq: 2 } }]);
}, 60000);

it("leaves messages committed after read-all started unread", async () => {
  const { a, b, chat } = await pair();
  expect((await send(b, chat.id)).status).toBe(201);
  const [all, fresh] = await overlap(lockNotification, [a.id], () => readAll(a), () => send(b, chat.id), "finish");
  expect(fresh.status).toBe(201);
  expect(all).toEqual({ status: 200, body: { updated: 1 } });
  expect((await list(a, "?unreadOnly=true")).items).toMatchObject([{ message: { id: fresh.body.message.id } }]);
  await count(a, 1);
}, 60000);

it("counts each row once across overlapping global and category read-all requests", async () => {
  const { a, b, chat } = await pair();
  for (let i = 0; i < 3; i++) expect((await send(b, chat.id)).status).toBe(201);
  const results = await overlap(lockNotification, [a.id],
    () => readAll(a), () => readAll(a, { category: "MESSAGE" }), "wait");
  expect(results).toEqual([{ status: 200, body: { updated: 3 } }, { status: 200, body: { updated: 0 } }]);
  await count(a, 0);
}, 60000);

it("allows a new message while a chat read waits to update the recipient's read position", async () => {
  const { a, b, chat } = await pair();
  expect((await send(b, chat.id)).status).toBe(201);
  const [marked, sent] = await overlap(
    'SELECT 1 FROM "ConversationParticipant" WHERE "conversationId" = $1 AND "accountId" = $2 FOR NO KEY UPDATE',
    [chat.id, a.id],
    () => request("POST", `/conversations/${chat.id}/read`, a, { seq: 1 }),
    () => send(b, chat.id), "finish");
  expect([marked.status, sent.status]).toEqual([200, 201]);
  expect((await request("GET", "/conversations/unread-count", a)).body.total).toBe(1);
  await count(a, 2);
}, 60000);
