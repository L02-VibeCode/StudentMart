import { expect, it, vi } from "vitest";
import { createListingDetailModel, detailAmount, detailPostedAt, detailStatus, ListingDetailError, type PublicListingDetail } from "../../src/features/listings/business/listing-detail-model";
import { createListingDetailRepository } from "../../src/features/listings/data/listing-detail-repository";
const fixture = (id = "00000000-0000-4000-8000-000000000001"): PublicListingDetail => ({
  id, type: "SELL", title: "Fixture listing", description: "Fixture description", images: [],
  category: { id: "category", name: "Books" }, area: { id: "area", name: "Dormitory" },
  owner: { id: "owner", displayName: "Owner", avatarUrl: null },
  lifecycle: { status: "OPEN", completion: null }, price: 85000, budget: null, exchangeWanted: null,
  condition: "USED_GOOD", createdAt: "2026-12-06T10:00:00.000Z", updatedAt: "2026-12-06T10:00:00.000Z",
});
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };

it("clears previous listing immediately and ignores responses for an older listing", async () => {
  const late = deferred<PublicListingDetail>(); const a = fixture(), b = fixture("00000000-0000-4000-8000-000000000002");
  const get = vi.fn(async () => a); const model = createListingDetailModel({ get });
  await model.load(a.id); expect(model.getSnapshot().listing?.id).toBe(a.id);
  get.mockReturnValueOnce(late.promise); const pending = model.load(a.id);
  expect(model.getSnapshot()).toMatchObject({ listing: null, status: "loading" });
  get.mockResolvedValueOnce(b); await model.load(b.id); late.resolve(a); await pending;
  expect(model.getSnapshot()).toMatchObject({ id: b.id, listing: b, status: "ready" }); model.dispose();
});
it("rechecks current server lifecycle and fails closed when closed, removed or reset", async () => {
  const item = fixture(); const get = vi.fn(async () => item); const model = createListingDetailModel({ get });
  await model.load(item.id); get.mockResolvedValueOnce({ ...item, lifecycle: { status: "CLOSED", completion: null } });
  expect(await model.recheck(item.id)).toBe(false); expect(model.getSnapshot().listing?.lifecycle.status).toBe("CLOSED");
  get.mockResolvedValueOnce({ ...item, lifecycle: { status: "REMOVED", completion: null } });
  expect(await model.recheck(item.id)).toBe(false); expect(model.getSnapshot()).toMatchObject({ listing: null, status: "removed" });
  const late = deferred<PublicListingDetail>(); get.mockReturnValueOnce(late.promise); const pending = model.recheck(item.id);
  model.reset(); late.resolve(item); expect(await pending).toBe(false); expect(model.getSnapshot().listing).toBeNull(); model.dispose();
});
it("allows open read recheck without claiming conversation permissions or creating a message", async () => {
  const item = fixture(); const get = vi.fn(async () => item); const model = createListingDetailModel({ get });
  await model.load(item.id); expect(await model.recheck(item.id)).toBe(true); expect(get).toHaveBeenCalledTimes(2);
  expect(model.getSnapshot()).not.toHaveProperty("contactReady"); model.dispose();
});
it("distinguishes domain errors and supports retry without exposing raw error strings", async () => {
  const get = vi.fn(async () => fixture()); const model = createListingDetailModel({ get });
  for (const [code, status] of [["UNAVAILABLE", "unavailable"], ["NOT_FOUND", "not-found"], ["REMOVED", "removed"], ["FORBIDDEN", "forbidden"]] as const) {
    get.mockRejectedValueOnce(new ListingDetailError(code, "private provider details")); await model.load(fixture().id);
    expect(model.getSnapshot()).toMatchObject({ status, listing: null }); expect(model.getSnapshot().message).not.toContain("private provider");
  }
  get.mockRejectedValueOnce(new Error("secret response")); await model.load(fixture().id); expect(model.getSnapshot().status).toBe("error");
  await model.load(fixture().id); expect(model.getSnapshot().status).toBe("ready"); model.dispose();
});
it("rejects mismatched identities and preserves gallery order from the domain source", async () => {
  const item = fixture(), images = [{ id: "second", url: "https://example.invalid/2.png", width: 2, height: 2 }, { id: "first", url: "https://example.invalid/1.png", width: 2, height: 2 }];
  const get = vi.fn(async () => ({ ...item, images })); const model = createListingDetailModel({ get });
  await model.load(item.id); expect(model.getSnapshot().listing?.images.map(image => image.id)).toEqual(["second", "first"]);
  await model.load("another-id"); expect(model.getSnapshot()).toMatchObject({ listing: null, status: "error" }); model.dispose();
});
it("formats price, nullable budget, exchange and all lifecycle outcomes without treating null as zero", () => {
  const item = fixture(); expect(detailAmount(item)).toBe("85.000đ");
  expect(detailAmount({ ...item, type: "BUY", budget: null })).toBe("Chưa khai báo ngân sách");
  expect(detailAmount({ ...item, type: "BUY", budget: 0 })).toBe("Ngân sách ≤ 0đ");
  expect(detailAmount({ ...item, type: "EXCHANGE", exchangeWanted: "A study lamp" })).toBe("Muốn đổi: A study lamp");
  expect(detailStatus(item)).toBe("Đang hiển thị");
  for (const [completion, label] of [["SOLD", "Đã bán"], ["FOUND", "Đã tìm được"], ["EXCHANGED", "Đã trao đổi"]] as const) expect(detailStatus({ ...item, lifecycle: { status: "COMPLETED", completion } })).toBe(label);
  expect(detailStatus({ ...item, lifecycle: { status: "CLOSED", completion: null } })).toBe("Đã đóng");
  expect(detailStatus({ ...item, lifecycle: { status: "REMOVED", completion: null } })).toBe("Đã gỡ");
  expect(detailPostedAt("invalid")).not.toContain("NaN"); expect(detailPostedAt(item.createdAt, Date.parse(item.createdAt) + 15 * 60000)).toBe("Đăng 15 phút trước");
});
it("production repository reads the public detail endpoint and rejects a mismatched identity", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const wire = {
    id, type: "SELL", title: "Fixture listing", description: "Fixture description", images: [],
    category: { id: "00000000-0000-4000-8000-000000000010", name: "Books" },
    area: { id: "00000000-0000-4000-8000-000000000011", name: "Dormitory" },
    owner: { id: "00000000-0000-4000-8000-000000000020", displayName: "Owner", avatarUrl: null },
    lifecycle: { status: "OPEN", completion: null }, price: 85000, condition: "USED_GOOD",
    createdAt: "2026-12-06T10:00:00.000Z", updatedAt: "2026-12-06T10:00:00.000Z",
  };
  const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ listing: wire }), { status: 200 }));
  const repository = createListingDetailRepository("http://api.invalid/", request as unknown as typeof fetch);
  expect(await repository.get(id)).toMatchObject({ id, type: "SELL", title: "Fixture listing", price: 85000, budget: null, condition: "USED_GOOD" });
  expect(request.mock.calls[0][0]).toBe(`http://api.invalid/api/v1/listings/${id}`);
  const mismatched = vi.fn(async () => new Response(JSON.stringify({ listing: { ...wire, id: "00000000-0000-4000-8000-000000000002" } }), { status: 200 }));
  await expect(createListingDetailRepository("http://api.invalid", mismatched as unknown as typeof fetch).get(id)).rejects.toThrow();
});
