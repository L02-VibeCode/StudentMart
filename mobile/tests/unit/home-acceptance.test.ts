import { expect, it, vi } from "vitest";
import { createHomeModel, featuredCategories, listingAmount, type HomeRepository, type HomeListingType, type PublicListingCard } from "../../src/features/listings/business/home-model";
import { createHomeRepository } from "../../src/features/listings/data/home-repository";
import { deferred } from "../support/auth-fixtures";

const card = (id: string, type: HomeListingType = "SELL"): PublicListingCard => ({
  id, type, title: "Fixture only", coverUrl: null, price: 85000, budget: null, exchangeWanted: null,
  ownerName: "Fixture", areaName: "Fixture area", createdAt: "2026-12-06T00:00:00Z",
});
const repository = (feed: HomeRepository["feed"]): HomeRepository => ({ categories: async () => [], feed });

it("keeps the newest type request authoritative when an earlier Home response arrives late", async () => {
  const old = deferred<{ items: PublicListingCard[]; nextCursor: string | null }>();
  const latest = deferred<{ items: PublicListingCard[]; nextCursor: string | null }>();
  const feed = vi.fn<HomeRepository["feed"]>().mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
  const model = createHomeModel(repository(feed));
  expect(model.getSnapshot().type).toBe("SELL");
  const first = model.load();
  model.selectType("BUY");
  latest.resolve({ items: [card("buy", "BUY")], nextCursor: "buy-page-2" });
  await vi.waitFor(() => expect(model.getSnapshot().feedStatus).toBe("ready"));
  old.resolve({ items: [card("old-sell")], nextCursor: "stale" });
  await first;
  expect(model.getSnapshot()).toMatchObject({ type: "BUY", nextCursor: "buy-page-2", items: [card("buy", "BUY")] });
  model.dispose();
});

it("deduplicates pages, refuses simultaneous load-more and ignores an old page after refresh", async () => {
  const page = deferred<{ items: PublicListingCard[]; nextCursor: string | null }>();
  const feed = vi.fn<HomeRepository["feed"]>()
    .mockResolvedValueOnce({ items: [card("a")], nextCursor: "p2" })
    .mockReturnValueOnce(page.promise)
    .mockResolvedValueOnce({ items: [card("fresh")], nextCursor: "fresh-p2" })
    .mockResolvedValueOnce({ items: [card("fresh"), card("next"), card("wrong-type", "BUY")], nextCursor: "fresh-p2" });
  const model = createHomeModel(repository(feed));
  await model.load();
  const pending = model.loadMore();
  await model.loadMore();
  expect(feed).toHaveBeenCalledTimes(2);
  await model.refresh();
  page.resolve({ items: [card("obsolete")], nextCursor: null });
  await pending;
  expect(model.getSnapshot().items.map(item => item.id)).toEqual(["fresh"]);
  await model.loadMore();
  expect(model.getSnapshot().items.map(item => item.id)).toEqual(["fresh", "next"]);
  expect(model.getSnapshot().nextCursor).toBeNull();
  model.dispose();
});

it("preserves loaded cards on paging failure and permits an explicit retry", async () => {
  const feed = vi.fn<HomeRepository["feed"]>()
    .mockResolvedValueOnce({ items: [card("kept")], nextCursor: "next" })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ items: [card("retried")], nextCursor: null });
  const model = createHomeModel(repository(feed));
  await model.load(); await model.loadMore();
  expect(model.getSnapshot()).toMatchObject({ feedStatus: "ready", pageError: true, items: [card("kept")], nextCursor: "next", loadingMore: false });
  await model.loadMore();
  expect(model.getSnapshot().items.map(item => item.id)).toEqual(["kept", "retried"]);
  expect(model.getSnapshot().pageError).toBe(false);
  model.dispose();
});

it("offers six existing catalog shortcuts without replacing or regrouping all sixteen categories", () => {
  const codes = ["PHONES_TABLETS", "BOOKS", "HOME_APPLIANCES", "ROOM_FURNITURE", "CLOTHING_ACCESSORIES", "OTHER_STUDENT_GOODS",
    "KITCHENWARE", "LAPTOPS_COMPUTERS", "ELECTRONIC_COMPONENTS", "TECH_ACCESSORIES", "TEXTBOOKS_MATERIALS",
    "STATIONERY_STUDY_TOOLS", "BAGS_BACKPACKS", "SPORTS_EQUIPMENT", "MUSICAL_INSTRUMENTS", "BICYCLES_ACCESSORIES"];
  const categories = codes.map((code, index) => ({ id: "category-" + index, code, name: code }));
  const before = JSON.stringify(categories);
  expect(featuredCategories(categories).map(category => category.id)).toEqual(categories.slice(0, 6).map(category => category.id));
  expect(JSON.stringify(categories)).toBe(before); expect(categories).toHaveLength(16);
  expect(featuredCategories(categories.filter(category => category.code !== "BOOKS"))).toHaveLength(5);
});

it("renders missing BUY budget and EXCHANGE intent without inventing a zero price", () => {
  expect(listingAmount(card("sell"))).toBe("85.000đ");
  expect(listingAmount({ ...card("buy", "BUY"), budget: null })).toBe("Chưa nêu ngân sách");
  expect(listingAmount({ ...card("buy", "BUY"), budget: 60000 })).toBe("Ngân sách ≤ 60.000đ");
  expect(listingAmount({ ...card("exchange", "EXCHANGE"), exchangeWanted: "Sách khác" })).toBe("Đổi: Sách khác");
  expect(listingAmount(card("exchange", "EXCHANGE"))).toBe("Trao đổi");
});

it("loads the public listing feed from the real endpoint, maps cards and carries the opaque cursor", async () => {
  const wire = {
    id: "00000000-0000-4000-8000-000000000010", type: "SELL", title: "Giáo trình Giải tích 1",
    category: { id: "00000000-0000-4000-8000-000000000001", name: "Sách" },
    area: { id: "00000000-0000-4000-8000-000000000002", name: "Ký túc xá khu A" },
    thumbnailUrl: "https://example.invalid/thumb.webp",
    owner: { id: "00000000-0000-4000-8000-000000000020", displayName: "Minh", avatarUrl: null },
    createdAt: "2026-12-06T00:00:00.000Z", price: 85000, condition: "USED_GOOD",
  };
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [wire], nextCursor: "cursor-2" }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [wire], nextCursor: null }), { status: 200 }));
  const repo = createHomeRepository("http://api.invalid/", request as unknown as typeof fetch);
  expect(await repo.feed({ type: "SELL", cursor: null })).toEqual({
    items: [{ id: wire.id, type: "SELL", title: wire.title, coverUrl: wire.thumbnailUrl, price: 85000, budget: null, exchangeWanted: null, ownerName: "Minh", areaName: "Ký túc xá khu A", createdAt: wire.createdAt }],
    nextCursor: "cursor-2",
  });
  expect(request.mock.calls[0][0]).toBe("http://api.invalid/api/v1/listings?type=SELL&limit=20");
  await repo.feed({ type: "SELL", cursor: "cursor-2" });
  expect(request.mock.calls[1][0]).toBe("http://api.invalid/api/v1/listings?type=SELL&limit=20&cursor=cursor-2");
});

it("rejects a malformed public page instead of rendering a partial feed", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ id: "not-a-uuid", type: "SELL", title: "Bad" }] }), { status: 200 }));
  const repo = createHomeRepository("http://api.invalid/", request as unknown as typeof fetch);
  await expect(repo.feed({ type: "SELL", cursor: null })).rejects.toThrow();
});

it("rejects malformed or duplicate catalog data instead of rendering ambiguous category shortcuts", async () => {
  const first = { id: "00000000-0000-4000-8000-000000000001", code: "BOOKS", name: "Books" };
  const invalidBodies = [
    { items: [{ ...first, id: "" }] },
    { items: [{ ...first, id: "not-an-id" }] },
    { items: [{ ...first, code: "" }] },
    { items: [{ ...first, name: " " }] },
    { items: [first, first] },
    { items: [first, { ...first, id: "00000000-0000-4000-8000-000000000002" }] },
  ];
  for (const body of invalidBodies) {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
    const repo = createHomeRepository("http://api.invalid", request as unknown as typeof fetch);
    await expect(repo.categories()).rejects.toThrow();
  }
});
