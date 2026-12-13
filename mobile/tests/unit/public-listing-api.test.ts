import { expect, it } from "vitest";
import { parsePublicCard, parsePublicDetail, parsePublicListingPage } from "../../src/features/listings/data/public-listing-api";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = {
  id: id(10), title: "Giáo trình dùng cho sinh viên",
  category: { id: id(1), name: "Sách" }, area: { id: id(2), name: "Ký túc xá" },
  thumbnailUrl: null as string | null,
  owner: { id: id(20), displayName: "Minh", avatarUrl: null as string | null },
  createdAt: "2026-12-06T00:00:00.000Z",
};

it("maps all three listing types and never invents a zero price", () => {
  expect(parsePublicCard({ ...base, type: "SELL", price: 0, condition: "USED_GOOD" }, "SELL")).toMatchObject({
    type: "SELL", price: 0, budget: null, exchangeWanted: null, coverUrl: null,
  });
  expect(parsePublicCard({ ...base, type: "BUY", budget: null }, "BUY")).toMatchObject({
    type: "BUY", price: null, budget: null, exchangeWanted: null,
  });
  expect(parsePublicCard({ ...base, type: "EXCHANGE", condition: "USED_FAIR", exchangeWanted: "Một quyển khác" }, "EXCHANGE")).toMatchObject({
    type: "EXCHANGE", price: null, budget: null, exchangeWanted: "Một quyển khác",
  });
});

it("rejects a card whose type differs from the requested feed", () => {
  expect(() => parsePublicCard({ ...base, type: "BUY", budget: 1000 }, "SELL")).toThrow();
});

it("rejects malformed prices, cursors and incomplete pages instead of casting", () => {
  expect(() => parsePublicCard({ ...base, type: "SELL", price: 1.5, condition: "USED_GOOD" })).toThrow();
  expect(() => parsePublicCard({ ...base, type: "SELL", price: -1, condition: "USED_GOOD" })).toThrow();
  expect(() => parsePublicCard({ ...base, type: "BUY", budget: undefined })).toThrow();
  expect(() => parsePublicCard({ ...base, type: "EXCHANGE", condition: "USED_GOOD", exchangeWanted: " " })).toThrow();
  expect(() => parsePublicListingPage({ items: [] })).toThrow();
  expect(() => parsePublicListingPage({ items: [], nextCursor: "x".repeat(1025) })).toThrow();
  expect(parsePublicListingPage({ items: [], nextCursor: null })).toEqual({ items: [], nextCursor: null });
});

it("maps the public detail projection and enforces lifecycle consistency", () => {
  const wire = {
    ...base, type: "SELL", description: "Mô tả chi tiết", images: [{ id: id(30), url: "https://example.invalid/a.webp", width: 800, height: 600 }],
    lifecycle: { status: "OPEN", completion: null }, price: 85000, condition: "USED_GOOD",
    updatedAt: "2026-12-06T01:00:00.000Z",
  };
  expect(parsePublicDetail(wire, id(10))).toMatchObject({
    id: id(10), type: "SELL", title: base.title, price: 85000, budget: null, exchangeWanted: null,
    condition: "USED_GOOD", lifecycle: { status: "OPEN", completion: null }, images: [{ id: id(30), width: 800, height: 600 }],
  });
  expect(() => parsePublicDetail({ ...wire, lifecycle: { status: "COMPLETED", completion: null } }, id(10))).toThrow();
  expect(() => parsePublicDetail({ ...wire, lifecycle: { status: "OPEN", completion: "SOLD" } }, id(10))).toThrow();
  expect(() => parsePublicDetail({ ...wire, images: [{ id: id(30), url: "http://example.invalid/a.webp", width: 800, height: 600 }] }, id(10))).toThrow();
  expect(() => parsePublicDetail({ ...wire, id: id(11) }, id(10))).toThrow();
});
