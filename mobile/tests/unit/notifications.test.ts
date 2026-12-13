import { describe, expect, it, vi } from "vitest";
import { AuthError } from "../../src/features/auth/business/auth";
import type { AuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createNotificationsModel, formatNotificationTime, type AppNotification, type NotificationsRepository } from "../../src/features/notifications/business/notifications";
import { createNotificationsRepository, parseNotification } from "../../src/features/notifications/data/notifications-repository";

const id = "10000000-0000-4000-8000-000000000001";
const conversationId = "20000000-0000-4000-8000-000000000002";
const listingId = "30000000-0000-4000-8000-000000000003";
const token = "s".repeat(43);
const createdAt = "2026-12-13T09:00:00.000Z";
function item(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id, type: "NEW_MESSAGE", category: "MESSAGE", read: false, readAt: null, createdAt,
    conversationId, actorName: "Minh Anh", actorAvatarUrl: null, listingId, listingTitle: "Giáo trình Toán", thumbnailUrl: null,
    ...overrides,
  };
}
function contractItem(overrides: Record<string, unknown> = {}) {
  return {
    id, type: "NEW_MESSAGE", category: "MESSAGE", read: false, readAt: null, createdAt,
    conversation: { id: conversationId }, message: { id: id, seq: 4 },
    listing: { id: listingId, title: "Giáo trình Toán", thumbnailUrl: null },
    actor: { id: listingId, displayName: "Minh Anh", avatarUrl: null },
    ...overrides,
  };
}
function authFixture() {
  const runPrivate = async <T>(action: (accessToken: string, signal: AbortSignal) => Promise<T>) => action(token, new AbortController().signal);
  return { runPrivate } as unknown as AuthCoordinator;
}

describe("notification API repository", () => {
  it("loads a real cursor page through the private session boundary", async () => {
    const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => new Response(JSON.stringify({ items: [contractItem()], nextCursor: "opaque cursor" }), { status: 200 }));
    const repository = createNotificationsRepository("https://api.example.test/", authFixture(), request as typeof fetch);
    await expect(repository.list(null)).resolves.toMatchObject({
      nextCursor: "opaque cursor",
      items: [{ id, conversationId, listingId, actorName: "Minh Anh", read: false }],
    });
    expect(request.mock.calls[0][0]).toBe("https://api.example.test/api/v1/notifications?limit=20");
    expect(request.mock.calls[0][1]).toMatchObject({ cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    await repository.list("opaque cursor");
    expect(request.mock.calls[1][0]).toBe("https://api.example.test/api/v1/notifications?limit=20&cursor=opaque+cursor");
  });

  it("marks read with POST and trusts the server response before updating state", async () => {
    const read = contractItem({ read: true, readAt: createdAt });
    const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => new Response(JSON.stringify({ notification: read }), { status: 200 }));
    const repository = createNotificationsRepository("https://api.example.test", authFixture(), request as typeof fetch);
    await expect(repository.markRead(id)).resolves.toMatchObject({ id, read: true, readAt: createdAt });
    expect(request.mock.calls[0][0]).toBe(`https://api.example.test/api/v1/notifications/${id}/read`);
    expect(request.mock.calls[0][1]).toMatchObject({ method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
    expect(request.mock.calls[0][1]?.body).toBeUndefined();
  });

  it("preserves display data but drops invalid or missing private references", () => {
    expect(parseNotification(contractItem({ conversation: { id: "bad-id" }, listing: undefined }))).toMatchObject({
      conversationId: null, listingId: null, listingTitle: null, actorName: "Minh Anh",
    });
    expect(() => parseNotification(contractItem({ read: true, readAt: null }))).toThrowError(AuthError);
  });

  it("maps an inaccessible notification to a safe error without leaking server text", async () => {
    const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "private detail" } }), { status: 404 }));
    const repository = createNotificationsRepository("https://api.example.test", authFixture(), request as typeof fetch);
    await expect(repository.markRead(id)).rejects.toMatchObject({ code: "NOT_FOUND", message: expect.not.stringContaining("private detail") });
  });
});

describe("notification state", () => {
  it("loads pages, appends cursor results without duplicates, and refreshes the first page", async () => {
    const first = item();
    const second = item({ id: "10000000-0000-4000-8000-000000000004" });
    const repository: NotificationsRepository = {
      list: vi.fn().mockResolvedValueOnce({ items: [first], nextCursor: "next" })
        .mockResolvedValueOnce({ items: [first, second], nextCursor: null })
        .mockResolvedValueOnce({ items: [second], nextCursor: null }),
      markRead: vi.fn(),
    };
    const model = createNotificationsModel(repository);
    await model.load();
    expect(model.getSnapshot()).toMatchObject({ status: "ready", items: [first], nextCursor: "next" });
    await model.loadMore();
    expect(model.getSnapshot()).toMatchObject({ items: [first, second], nextCursor: null });
    await model.refresh();
    expect(model.getSnapshot()).toMatchObject({ items: [second], status: "ready" });
    model.dispose();
  });

  it("keeps unread state after failure and changes it only after a server-confirmed retry", async () => {
    const confirmed = item({ read: true, readAt: createdAt });
    const repository: NotificationsRepository = {
      list: vi.fn().mockResolvedValue({ items: [item()], nextCursor: null }),
      markRead: vi.fn().mockRejectedValueOnce(new AuthError("NOT_FOUND", "Không còn khả dụng."))
        .mockResolvedValueOnce(confirmed),
    };
    const model = createNotificationsModel(repository);
    await model.load();
    await expect(model.markRead(id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(model.getSnapshot().items[0].read).toBe(false);
    expect(model.getSnapshot().actionErrors[id]).toBe("Không còn khả dụng.");
    await expect(model.markRead(id)).resolves.toMatchObject({ read: true, readAt: createdAt });
    expect(model.getSnapshot().items[0]).toMatchObject({ read: true, readAt: createdAt });
    expect(model.getSnapshot().actionErrors[id]).toBe("");
    model.dispose();
  });

  it("reloads page one when the caller-bound cursor expires", async () => {
    const repository: NotificationsRepository = {
      list: vi.fn().mockResolvedValueOnce({ items: [item()], nextCursor: "old" })
        .mockRejectedValueOnce(new AuthError("INVALID_CURSOR", "Cursor expired."))
        .mockResolvedValueOnce({ items: [item({ id: "10000000-0000-4000-8000-000000000005" })], nextCursor: null }),
      markRead: vi.fn(),
    };
    const model = createNotificationsModel(repository);
    await model.load();
    await model.loadMore();
    await vi.waitFor(() => expect(model.getSnapshot().items[0].id).toBe("10000000-0000-4000-8000-000000000005"));
    expect(repository.list).toHaveBeenCalledTimes(3);
    model.dispose();
  });

  it("clears account data on dispose and formats notification time", async () => {
    const repository: NotificationsRepository = { list: vi.fn().mockResolvedValue({ items: [item()], nextCursor: null }), markRead: vi.fn() };
    const model = createNotificationsModel(repository);
    await model.load();
    model.dispose();
    expect(model.getSnapshot().items).toEqual([]);
    expect(formatNotificationTime("2026-12-13T09:00:00.000Z", Date.parse("2026-12-13T09:00:45.000Z"))).toBe("Vừa xong");
  });
});
