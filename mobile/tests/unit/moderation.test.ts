import { expect, it, vi } from "vitest";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createModerationModel } from "../../src/features/moderation/business/moderation";
import { createModerationRepository } from "../../src/features/moderation/data/moderation-repository";
import { account, credential, expiresAt, now } from "../support/auth-fixtures";

async function authenticatedAuth() {
  const a = account();
  const api = {
    login: vi.fn().mockResolvedValue({ account: a, session: { token: credential().token, expiresAt } }),
    me: vi.fn().mockResolvedValue(a),
    logout: vi.fn().mockResolvedValue(undefined),
  };
  const auth = createAuthCoordinator(
    api,
    { async read() { return null; }, async write() {}, async clear() {} },
    () => now,
  );
  await auth.login({ email: a.email, password: "password" });
  return auth;
}

const targetListingId = "33333333-3333-4333-8333-333333333333";
const targetAccountId = "44444444-4444-4444-8444-444444444444";

it("submits reports with strict validation and maps server errors safely", async () => {
  const auth = await authenticatedAuth();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          report: {
            id: "55555555-5555-4555-8555-555555555555",
            targetType: "LISTING",
            targetId: targetListingId,
            reason: "SCAM",
            description: "Yêu cầu chuyển cọc trước",
            status: "PENDING",
            createdAt: "2026-12-20T09:00:00.000Z",
          },
        }),
        { status: 201 },
      ),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "REPORT_ALREADY_PENDING", message: "raw" } }), { status: 409 }),
    );

  const repo = createModerationRepository("https://api.example.invalid", auth, fetcher as unknown as typeof fetch);
  const model = createModerationModel(repo, auth);

  // OTHER without description must be rejected client-side before hitting network
  expect(
    await model.submitReport({ targetType: "LISTING", targetId: targetListingId, reason: "OTHER", description: "   " }),
  ).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();

  const created = await model.submitReport({
    targetType: "LISTING",
    targetId: targetListingId,
    reason: "SCAM",
    description: " Yêu cầu chuyển cọc trước ",
  });
  expect(created?.status).toBe("PENDING");
  expect(fetcher.mock.calls[0][0]).toBe("https://api.example.invalid/api/v1/reports");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    targetType: "LISTING",
    targetId: targetListingId,
    reason: "SCAM",
    description: "Yêu cầu chuyển cọc trước",
  });

  expect(
    await model.submitReport({ targetType: "LISTING", targetId: targetListingId, reason: "SPAM" }),
  ).toBeNull();
  expect(model.getSnapshot().reportError).toContain("đang chờ xem xét");
  model.dispose();
});

it("loads blocked accounts with cursor paging, blocks via PUT, unblocks via DELETE 204, and clears on logout", async () => {
  const auth = await authenticatedAuth();
  const blockItem = {
    account: { id: targetAccountId, displayName: "Minh Anh", avatarUrl: null },
    blockedAt: "2026-12-20T09:00:00.000Z",
  };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ block: blockItem }), { status: 201 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));

  const repo = createModerationRepository("https://api.example.invalid", auth, fetcher as unknown as typeof fetch);
  const model = createModerationModel(repo, auth);

  await model.loadBlocks();
  expect(model.getSnapshot().blocks).toEqual([]);

  expect(await model.blockUser(targetAccountId)).toBe(true);
  expect(model.isBlocked(targetAccountId)).toBe(true);
  expect(fetcher.mock.calls[1][0]).toBe(`https://api.example.invalid/api/v1/me/blocks/${targetAccountId}`);
  expect(fetcher.mock.calls[1][1].method).toBe("PUT");

  expect(await model.unblockUser(targetAccountId)).toBe(true);
  expect(model.isBlocked(targetAccountId)).toBe(false);
  expect(fetcher.mock.calls[2][1].method).toBe("DELETE");

  await auth.endSession();
  expect(model.getSnapshot().blocksStatus).toBe("idle");
  expect(model.getSnapshot().blocks).toEqual([]);
  model.dispose();
});
