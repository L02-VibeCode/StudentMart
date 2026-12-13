import { afterEach, expect, it, vi } from "vitest";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createChatRepository } from "../../src/features/chat/data/chat-repository";
import { account, credential, expiresAt, now } from "../support/auth-fixtures";

afterEach(() => vi.unstubAllGlobals());

async function setup(fetchMock: typeof fetch) {
  const member = account();
  const auth = createAuthCoordinator({
    login: vi.fn().mockResolvedValue({ account: member, session: { token: credential().token, expiresAt } }),
    me: vi.fn().mockResolvedValue(member), logout: vi.fn().mockResolvedValue(undefined),
  }, { async read() { return null; }, async write() {}, async clear() {} }, () => now);
  await auth.login({ email: member.email, password: "test-password" });
  vi.stubGlobal("fetch", fetchMock);
  return createChatRepository("https://api.example.invalid", auth);
}

const conversation = {
  id: "10000000-0000-4000-8000-000000000001",
  listing: { id: "20000000-0000-4000-8000-000000000001", type: "SELL", title: "Giáo trình", status: "OPEN", thumbnailUrl: null },
  counterpart: { id: "30000000-0000-4000-8000-000000000001", displayName: "Bạn bán hàng", avatarUrl: null },
  myRole: "INITIATOR", lastMessage: { seq: 8, senderId: "30000000-0000-4000-8000-000000000001", text: "Còn hàng nhé", createdAt: "2026-11-14T10:00:00.000Z" },
  unreadCount: 2, canSend: true, createdAt: "2026-11-14T09:00:00.000Z", updatedAt: "2026-11-14T10:00:00.000Z",
};

it("parses inbox preview per the API contract, including cursor pagination", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ items: [conversation], nextCursor: "opaque cursor" }), { status: 200 }));
  const repository = await setup(request as unknown as typeof fetch);
  await expect(repository.inbox("prior cursor")).resolves.toEqual({
    items: [{ id: conversation.id, listing: conversation.listing, peer: conversation.counterpart,
      lastMessage: { seq: 8, senderId: conversation.counterpart.id, body: "Còn hàng nhé", createdAt: conversation.lastMessage.createdAt }, unread: 2 }],
    nextCursor: "opaque cursor",
  });
  expect(request.mock.calls[0][0]).toBe("https://api.example.invalid/api/v1/conversations?limit=30&cursor=prior%20cursor");
  expect(request.mock.calls[0][1]?.cache).toBe("no-store");
});

it("loads conversation detail and history, sends with the same idempotency key, and marks read", async () => {
  const message = { id: "40000000-0000-4000-8000-000000000001", conversationId: conversation.id, seq: 9,
    senderId: account().id, text: "Xin chào", createdAt: "2026-11-14T10:01:00.000Z", clientMessageId: "50000000-0000-4000-8000-000000000001" };
  const incoming = { ...message, id: "40000000-0000-4000-8000-000000000002", seq: 10, senderId: conversation.counterpart.id, text: "Chào bạn", clientMessageId: null };
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(JSON.stringify({ conversation }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [message], nextCursor: "8" }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ message }), { status: 201 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ conversationId: conversation.id, lastReadSeq: 9 }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [incoming], nextCursor: null }), { status: 200 }));
  const repository = await setup(request as unknown as typeof fetch);
  await expect(repository.conversation(conversation.id)).resolves.toMatchObject({ peer: conversation.counterpart, listing: conversation.listing, canSend: true });
  await expect(repository.history(conversation.id, "7")).resolves.toMatchObject({ items: [{ id: message.id, seq: 9, body: "Xin chào" }], nextBefore: "8" });
  await expect(repository.send(conversation.id, "Xin chào", message.clientMessageId)).resolves.toMatchObject({ id: message.id, clientId: message.clientMessageId });
  await repository.read(conversation.id, 9);
  await expect(repository.updates(conversation.id, 9)).resolves.toMatchObject({ items: [{ id: incoming.id, seq: 10 }], nextAfter: null });
  expect(request.mock.calls.map(call => call[0])).toEqual([
    `https://api.example.invalid/api/v1/conversations/${conversation.id}`,
    `https://api.example.invalid/api/v1/conversations/${conversation.id}/messages?limit=50&before=7`,
    `https://api.example.invalid/api/v1/conversations/${conversation.id}/messages`,
    `https://api.example.invalid/api/v1/conversations/${conversation.id}/read`,
    `https://api.example.invalid/api/v1/conversations/${conversation.id}/messages?limit=50&after=9`,
  ]);
  expect(request.mock.calls[2][1]?.headers).toMatchObject({ "Idempotency-Key": message.clientMessageId });
  expect(JSON.parse(String(request.mock.calls[2][1]?.body))).toEqual({ text: "Xin chào" });
  expect(JSON.parse(String(request.mock.calls[3][1]?.body))).toEqual({ seq: 9 });
});

it("rejects invalid conversation identifiers and malformed API payloads", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ items: [{ ...conversation, lastMessage: { ...conversation.lastMessage, text: "" } }], nextCursor: null }), { status: 200 }));
  const repository = await setup(request as unknown as typeof fetch);
  await expect(repository.conversation("not-a-uuid")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  await expect(repository.inbox()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  expect(request).toHaveBeenCalledOnce();
});
