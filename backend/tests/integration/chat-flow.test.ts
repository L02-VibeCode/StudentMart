import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import { DataSource, In } from "typeorm";
import { expect, it, onTestFinished, vi } from "vitest";
import { parse } from "yaml";
import { createAuthCoordinator } from "../../../mobile/src/features/auth/business/auth-coordinator";
import { createAuthApi } from "../../../mobile/src/features/auth/data/auth-api";
import { createCredentialStore } from "../../../mobile/src/features/auth/data/credential-store";
import { Account, AccountRole } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { Area } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { Conversation } from "../../src/modules/chat/business/conversation.entity";
import { Listing, ListingCategory, ListingMutation } from "../../src/modules/listings/business/listing.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(parse(readFileSync("../docs/contracts/chat.openapi.yaml", "utf8")), "chat");

const inboxPath = "/conversations";
const detailPath = "/conversations/{conversationId}";
const messagesPath = detailPath + "/messages";
const readPath = detailPath + "/read";
const unreadPath = inboxPath + "/unread-count";

type Message = {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  text: string;
  createdAt: string;
  clientMessageId: string | null;
};
type Thread = {
  id: string;
  listing: { id: string; status: string };
  lastMessage: Pick<Message, "seq" | "senderId" | "text" | "createdAt"> | null;
  canSend: boolean;
  unreadCount: number;
};
type Page<T> = { items: T[]; nextCursor: string | null };
type RequestOptions = {
  id?: string;
  query?: Record<string, string>;
  body?: object;
  key?: string;
  replayed?: boolean;
  error?: string;
};

function chatClient(origin: string, token: string) {
  async function request(method: "get" | "post", path: string, status: number, options: RequestOptions = {}) {
    const { id, query, body, key, replayed = false, error } = options;
    const url = new URL(`/api/v1${path.replace("{conversationId}", id ?? "")}`, origin);
    url.search = new URLSearchParams(query).toString();
    const response = await fetch(url, {
      method: method.toUpperCase(),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body && { "Content-Type": "application/json" }),
        ...(key && { "Idempotency-Key": key }),
      },
      body: JSON.stringify(body),
    });
    const label = `${method} ${path} ${response.status}`;
    expect(response.status, label).toBe(status);
    expect(response.headers.get("cache-control"), label).toBe("no-store");
    expect(response.headers.get("content-type"), label).toMatch(/^application\/json\b/i);
    if (method === "post" && path === messagesPath && status === 201) {
      expect(response.headers.get("idempotency-replayed"), label).toBe(String(replayed));
    }
    const pointer = path.replaceAll("/", "~1");
    const schema = `chat#/paths/${pointer}/${method}/responses/${status}/content/application~1json/schema`;
    const validate = ajv.getSchema(schema);
    if (!validate) throw new Error(`Missing response schema for ${label}`);
    const data = await response.json();
    expect(validate(data), `${label} ${ajv.errorsText(validate.errors)}`).toBe(true);
    if (error) expect(data.error.code, label).toBe(error);
    return data;
  }

  return {
    request,
    async open(listingId: string, status = 201): Promise<Thread> {
      return (await request("post", inboxPath, status, { body: { listingId } })).conversation;
    },
    async detail(id: string): Promise<Thread> {
      return (await request("get", detailPath, 200, { id })).conversation;
    },
    inbox: (query?: Record<string, string>): Promise<Page<Thread>> => request("get", inboxPath, 200, { query }),
    messages: (id: string, query?: Record<string, string>): Promise<Page<Message>> =>
      request("get", messagesPath, 200, { id, query }),
    async send(id: string, text: string = randomUUID(), key: string = randomUUID(), replayed = false): Promise<Message> {
      const { message } = await request("post", messagesPath, 201, { id, body: { text }, key, replayed });
      expect(message.conversationId).toBe(id);
      expect(message.clientMessageId).toBe(key);
      expect(message.text === text).toBe(true);
      return message;
    },
    async read(id: string, seq: number) {
      const result = await request("post", readPath, 200, { id, body: { seq } });
      expect(result.unreadCount).toBe(0);
    },
    async unread(): Promise<number> {
      return (await request("get", unreadPath, 200)).total;
    },
  };
}

async function fixture() {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  const source = await new DataSource(databaseOptions(config)).initialize();
  const ids: string[] = [];
  const areaId = randomUUID(), categoryId = randomUUID();
  let app: Awaited<ReturnType<typeof authApp>> | undefined;
  onTestFinished(async () => {
    try {
      await app?.close();
      await source.transaction(async manager => {
        if (ids.length) {
          await manager.delete(Conversation, { ownerId: In(ids) });
          await manager.delete(ListingMutation, { actorId: In(ids) });
          await manager.delete(Listing, { ownerId: In(ids) });
          await manager.delete(AuthSession, { accountId: In(ids) });
          await manager.delete(Account, { id: In(ids) });
        }
        await manager.delete(ListingCategory, categoryId);
        await manager.delete(Area, areaId);
      });
    } finally {
      await source.destroy();
    }
  });
  await source.getRepository(Area).insert({ id: areaId, code: randomUUID(), name: "Chat flow area" });
  await source.getRepository(ListingCategory).insert({ id: categoryId, code: randomUUID(), name: "Chat flow category" });
  app = await authApp(source);
  await app.listen({ host: "127.0.0.1", port: 0 });
  const origin = await app.getUrl();
  const api = createAuthApi(origin);
  async function account(label: string, role = AccountRole.MEMBER) {
    const input = { email: `chat-flow-${randomUUID()}@example.invalid`, password: randomUUID() };
    const saved = await new AccountsService(source.getRepository(Account)).create({ ...input, displayName: label });
    ids.push(saved.id);
    if (role === AccountRole.ADMIN) await source.getRepository(Account).update(saved.id, { role });
    return { id: saved.id, input };
  }
  async function member(label: string, role = AccountRole.MEMBER) {
    const { id, input } = await account(label, role);
    const result = await api.login(input);
    expect(result.account.id).toBe(id);
    expect(result.account.role).toBe(role);
    return { id, token: result.session.token, ...chatClient(origin, result.session.token) };
  }
  async function publish(owner: { token: string }) {
    async function post(path: string, body: object, status: number) {
      const response = await fetch(`${origin}/api/v1${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.token}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(status);
      return (await response.json()).listing;
    }
    let listing = await post("/listings", {
      type: "BUY", title: "Chat flow listing", description: "Integration fixture", categoryId, areaId, budget: null, mediaIds: [],
    }, 201);
    expect(listing.lifecycle.status).toBe("OPEN");
    return {
      id: listing.id as string,
      async transition(action: "CLOSE" | "REMOVE") {
        listing = await post(`/me/listings/${listing.id}/transitions`, { action, expectedVersion: listing.version }, 200);
        expect(listing.lifecycle.status).toBe(action === "CLOSE" ? "CLOSED" : "REMOVED");
      },
    };
  }
  return { member, publish, account, origin, source, api };
}

function checkMessages(actual: Message[], sent: Message[], viewer: string) {
  expect(actual.map(m => m.id)).toEqual(sent.map(m => m.id));
  for (const [index, message] of actual.entries()) {
    const { text, ...fields } = message;
    const { text: expected, ...original } = sent[index];
    expect(text === expected, `Message at index ${index} changed`).toBe(true);
    expect(fields).toEqual({ ...original, clientMessageId: original.senderId === viewer ? original.clientMessageId : null });
  }
}

it("exchanges messages, marks displayed messages read and reconciles a lost acknowledgement", async () => {
  const { member, publish } = await fixture();
  const a = await member("A"), b = await member("B");
  const listing = await publish(a);
  const { id } = await b.open(listing.id);
  expect((await b.open(listing.id, 200)).id).toBe(id);
  for (const client of [a, b]) {
    expect((await client.inbox()).items.length).toBe(0);
    const detail = await client.detail(id);
    expect(detail.id).toBe(id);
    expect(detail.lastMessage === null).toBe(true);
  }

  const first = await b.send(id);
  expect(first.senderId).toBe(b.id);
  expect(first.seq).toBe(1);
  const received = await a.messages(id, { after: "0" });
  checkMessages(received.items, [first], a.id);
  expect(received.nextCursor).toBeNull();
  const inboxCounts = async () => (await a.inbox()).items.map(c => [c.id, c.unreadCount]);
  expect(await inboxCounts()).toEqual([[id, 1]]);
  expect(await a.unread()).toBe(1);
  await a.read(id, received.items[0].seq);
  expect(await inboxCounts()).toEqual([[id, 0]]);
  expect(await a.unread()).toBe(0);

  const reply = await a.send(id);
  expect(reply.senderId).toBe(a.id);
  expect(reply.seq).toBe(2);
  const poll = await b.messages(id, { after: String(first.seq) });
  checkMessages(poll.items, [reply], b.id);
  expect(poll.nextCursor).toBeNull();

  const key = randomUUID(), text = randomUUID();
  const bubbles = new Map<string, string | null>([[key, null]]);
  // Validate the lost acknowledgement at the HTTP boundary only.
  await b.request("post", messagesPath, 201, { id, key, body: { text } });
  const recovered = await b.messages(id, { after: String(poll.items[0].seq) });
  expect(recovered.items.length).toBe(1);
  const [message] = recovered.items;
  expect(message.seq).toBe(3);
  expect(message.senderId).toBe(b.id);
  expect(message.clientMessageId).toBe(key);
  expect(message.text === text).toBe(true);
  bubbles.set(message.clientMessageId!, message.id);
  expect([...bubbles]).toEqual([[key, message.id]]);
  const replay = await b.send(id, text, key, true);
  checkMessages([replay], [message], b.id);
  await b.request("post", messagesPath, 409, { id, key, body: { text: randomUUID() }, error: "IDEMPOTENCY_CONFLICT" });
  expect((await b.messages(id, { after: String(message.seq) })).items.length).toBe(0);
  for (const client of [a, b]) {
    const history = await client.messages(id);
    checkMessages(history.items, [first, reply, message], client.id);
    expect(history.nextCursor).toBeNull();
    expect((await client.detail(id)).lastMessage?.seq).toBe(3);
  }
}, 30000);

it("rebuilds 11 messages in both directions and refreshes a paginated inbox with its unread total", async () => {
  const { member, publish } = await fixture();
  const a = await member("A"), b = await member("B"), c = await member("C");
  const listing = await publish(a);
  const first = await b.open(listing.id);
  const sent: Message[] = [];
  for (let seq = 1; seq <= 11; seq++) {
    const sender = seq % 2 ? b : a;
    const message = await sender.send(first.id);
    expect(message.seq).toBe(seq);
    expect(message.senderId).toBe(sender.id);
    sent.push(message);
  }
  expect(new Set(sent.map(m => m.id)).size).toBe(11);
  for (const direction of ["before", "after"] as const) {
    const history: Message[] = [];
    let cursor: string | null = direction === "after" ? "0" : null;
    for (const size of [4, 4, 3]) {
      const query: Record<string, string> = { limit: "4" };
      if (cursor !== null) query[direction] = cursor;
      const page = await a.messages(first.id, query);
      expect(page.items.length).toBe(size);
      if (direction === "before") history.unshift(...page.items);
      else history.push(...page.items);
      const edge = direction === "before" ? page.items[0] : page.items.at(-1)!;
      expect(page.nextCursor).toBe(history.length === sent.length ? null : String(edge.seq));
      cursor = page.nextCursor;
    }
    checkMessages(history, sent, a.id);
  }

  const second = await b.open((await publish(a)).id);
  const third = await c.open(listing.id);
  await b.send(second.id);
  await c.send(third.id);
  async function checkInbox(order: string[], counts: number[]) {
    const page = await a.inbox({ limit: "2" });
    expect(page.items.length).toBe(2);
    expect(Boolean(page.nextCursor)).toBe(true);
    const rest = await a.inbox({ limit: "2", cursor: page.nextCursor! });
    expect(rest.nextCursor).toBeNull();
    const all = [...page.items, ...rest.items];
    expect(all.map(thread => thread.id)).toEqual(order);
    expect(all.map(thread => thread.unreadCount)).toEqual(counts);
    expect(await a.unread()).toBe(all.reduce((sum, thread) => sum + thread.unreadCount, 0));
  }
  await checkInbox([third.id, second.id, first.id], [1, 1, 1]);
  await b.send(first.id);
  await checkInbox([first.id, third.id, second.id], [2, 1, 1]);
}, 30000);

async function denyThread(client: ReturnType<typeof chatClient>, id: string, status: 401 | 403) {
  const error = status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN";
  await client.request("get", detailPath, status, { id, error });
  await client.request("get", messagesPath, status, { id, error });
  await client.request("post", messagesPath, status, { id, error, body: { text: randomUUID() }, key: randomUUID() });
  await client.request("post", readPath, status, { id, error, body: { seq: 1 } });
}

it("isolates contacts on the same listing and keeps existing chats writable until removal", async () => {
  const { member, publish } = await fixture();
  const a = await member("A"), b = await member("B"), c = await member("C");
  const d = await member("D"), admin = await member("Admin", AccountRole.ADMIN);
  const listing = await publish(a);
  const { id } = await b.open(listing.id);
  const other = await c.open(listing.id);
  expect(other.id).not.toBe(id);
  const first = await b.send(id);
  await c.send(other.id);
  await denyThread(b, other.id, 403);
  await denyThread(c, id, 403);
  await denyThread(admin, id, 403);
  await denyThread(admin, other.id, 403);

  async function checkState(status: "CLOSED" | "REMOVED") {
    for (const client of [a, b]) {
      const detail = await client.detail(id);
      const item = (await client.inbox()).items.find(thread => thread.id === id);
      for (const view of [detail, item]) {
        expect(view?.listing.id).toBe(listing.id);
        expect(view?.listing.status).toBe(status);
        expect(view?.canSend).toBe(status === "CLOSED");
      }
    }
  }
  await listing.transition("CLOSE");
  await checkState("CLOSED");
  await d.request("post", inboxPath, 409, { body: { listingId: listing.id }, error: "LISTING_NOT_OPEN" });
  const reply = await a.send(id);
  const followUp = await b.send(id);
  expect([reply.senderId, followUp.senderId]).toEqual([a.id, b.id]);

  await listing.transition("REMOVE");
  await checkState("REMOVED");
  expect((await a.detail(id)).unreadCount).toBe(1);
  for (const client of [a, b]) {
    await client.request("post", messagesPath, 409, {
      id, body: { text: randomUUID() }, key: randomUUID(), error: "CONVERSATION_READ_ONLY",
    });
    const history = await client.messages(id);
    checkMessages(history.items, [first, reply, followUp], client.id);
    await client.read(id, history.items.at(-1)!.seq);
    expect((await client.detail(id)).unreadCount).toBe(0);
  }
}, 30000);

it("discards a late inbox across mobile account switches and rejects the revoked session on all chat routes", async () => {
  const { member, account, publish, source, origin, api } = await fixture();
  const a = await member("A"), b = await account("B"), c = await account("C");
  const listing = await publish(a);
  const records = new Map<string, string>();
  const store = createCredentialStore({
    async getItemAsync(key) { return records.get(key) ?? null; },
    async setItemAsync(key, value) { records.set(key, value); },
    async deleteItemAsync(key) { records.delete(key); },
  });
  const auth = createAuthCoordinator(api, store);
  const inboxIds = async (token: string) => {
    const page = await chatClient(origin, token).inbox();
    expect(page.nextCursor).toBeNull();
    return page.items.map(thread => thread.id);
  };
  async function loginAndContact(person: typeof b) {
    await auth.login(person.input);
    expect(auth.getSnapshot().account?.id).toBe(person.id);
    const thread = await auth.runPrivate(token => chatClient(origin, token).open(listing.id));
    await a.send(thread.id);
    expect(await auth.runPrivate(inboxIds)).toEqual([thread.id]);
    return thread.id;
  }
  async function logout(accountId: string) {
    await auth.endSession();
    expect(auth.getSnapshot().status).toBe("guest");
    expect(records.size).toBe(0);
    // Local logout can finish before the server commits the revocation.
    await vi.waitFor(async () => {
      const session = await source.getRepository(AuthSession).findOneByOrFail({ accountId });
      expect(session.revokedAt).toBeInstanceOf(Date);
    }, { timeout: 5000 });
  }

  const bId = await loginAndContact(b);
  const credential = await store.read();
  if (!credential || credential.accountId !== b.id) throw new Error("Missing B session");
  const old = chatClient(origin, credential.token);
  let arrived!: () => void, release!: () => void;
  const received = new Promise<void>(resolve => { arrived = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const late = auth.runPrivate(async token => {
    const ids = await inboxIds(token);
    expect(ids).toEqual([bId]);
    arrived();
    await gate;
    return ids;
  });
  try {
    await Promise.race([received, late]);
    await logout(b.id);
    const error = "UNAUTHENTICATED";
    await old.request("post", inboxPath, 401, { body: { listingId: listing.id }, error });
    await old.request("get", inboxPath, 401, { error });
    await old.request("get", unreadPath, 401, { error });
    await denyThread(old, bId, 401);

    const cId = await loginAndContact(c);
    expect(cId).not.toBe(bId);
    release();
    await expect(late).rejects.toMatchObject({ code: "STALE_SESSION" });
    expect(auth.getSnapshot().account?.id).toBe(c.id);
    expect(await auth.runPrivate(inboxIds)).toEqual([cId]);

    await logout(c.id);
    await auth.login(b.input);
    expect(auth.getSnapshot().account?.id).toBe(b.id);
    expect(await auth.runPrivate(inboxIds)).toEqual([bId]);
  } finally {
    release();
  }
}, 30000);
