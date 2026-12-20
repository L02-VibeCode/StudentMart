import { expect, it, vi } from "vitest";
import { createPublicUserRepository, parsePublicUserProfile } from "../../src/features/profile/data/public-user-repository";

const userId = "00000000-0000-4000-8000-000000000001";
const listingId = "00000000-0000-4000-8000-000000000010";

it("parses public user profile with school verification and open listings", async () => {
  const payload = {
    user: {
      id: userId,
      displayName: "Nguyễn Khang Nguyên",
      avatarUrl: "https://example.invalid/avatar.webp",
      bio: "Sinh viên CNTT",
      area: { id: "00000000-0000-4000-8000-000000000002", name: "KTX Khu A" },
      schoolVerification: {
        status: "VERIFIED",
        school: { id: "00000000-0000-4000-8000-000000000003", name: "ĐH Khoa học Tự nhiên" },
      },
      listings: [
        {
          id: listingId,
          type: "SELL",
          title: "Giáo trình Giải tích 1",
          price: 85000,
          thumbnailUrl: "https://example.invalid/book.webp",
          area: { id: "00000000-0000-4000-8000-000000000002", name: "KTX Khu A" },
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ],
    },
  };

  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(
    new Response(JSON.stringify(payload), { status: 200 }),
  );
  const repo = createPublicUserRepository("http://api.invalid/", request as unknown as typeof fetch);
  const result = await repo.get(userId);

  expect(request.mock.calls[0][0]).toBe(`http://api.invalid/api/v1/users/${userId}`);
  expect(result).toMatchObject({
    id: userId,
    displayName: "Nguyễn Khang Nguyên",
    verified: true,
    schoolName: "ĐH Khoa học Tự nhiên",
    areaName: "KTX Khu A",
    bio: "Sinh viên CNTT",
  });
  expect(result.listings).toHaveLength(1);
  expect(result.listings[0]).toMatchObject({
    id: listingId,
    type: "SELL",
    title: "Giáo trình Giải tích 1",
    price: 85000,
  });
});

it("rejects malformed user profile responses", () => {
  expect(() => parsePublicUserProfile({ user: { id: "bad-id", displayName: "Test" } })).toThrow();
});
