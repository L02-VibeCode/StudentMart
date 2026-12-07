export type DetailListingType = "SELL" | "BUY" | "EXCHANGE";
export type PublicListingDetail = {
  id: string; type: DetailListingType; title: string; description: string;
  images: { id: string; url: string; width: number; height: number }[];
  category: { id: string; name: string }; area: { id: string; name: string };
  owner: { id: string; displayName: string; avatarUrl: string | null };
  lifecycle: { status: "OPEN" | "COMPLETED" | "CLOSED" | "REMOVED"; completion: "SOLD" | "FOUND" | "EXCHANGED" | null };
  price: number | null; budget: number | null; exchangeWanted: string | null;
  condition: "USED_GOOD" | "USED_FAIR" | "NEEDS_REPAIR" | null;
  createdAt: string; updatedAt: string;
};
/** Internal domain port pending #49. This does not declare a production HTTP endpoint. */
export interface ListingDetailRepository { get(id: string): Promise<PublicListingDetail> }
export class ListingDetailError extends Error {
  constructor(public readonly code: "UNAVAILABLE" | "NOT_FOUND" | "REMOVED" | "FORBIDDEN", message: string) { super(message); }
}
export function detailStatus(listing: PublicListingDetail): string {
  if (listing.lifecycle.status === "OPEN") return "Đang hiển thị";
  if (listing.lifecycle.status === "CLOSED") return "Đã đóng";
  if (listing.lifecycle.status === "REMOVED") return "Đã gỡ";
  return listing.lifecycle.completion === "SOLD" ? "Đã bán" : listing.lifecycle.completion === "FOUND" ? "Đã tìm được" : listing.lifecycle.completion === "EXCHANGED" ? "Đã trao đổi" : "Đã hoàn tất";
}
export function detailAmount(listing: PublicListingDetail): string {
  const money = (value: number) => value.toLocaleString("vi-VN") + "đ";
  if (listing.type === "SELL") return listing.price === null ? "Chưa có giá" : money(listing.price);
  if (listing.type === "BUY") return listing.budget === null ? "Chưa khai báo ngân sách" : "Ngân sách ≤ " + money(listing.budget);
  return listing.exchangeWanted?.trim() ? "Muốn đổi: " + listing.exchangeWanted : "Trao đổi";
}
export function detailPostedAt(value: string, now = Date.now()): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Chưa có thời gian đăng";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return "Vừa đăng";
  if (minutes < 60) return "Đăng " + minutes + " phút trước";
  if (minutes < 1440) return "Đăng " + Math.floor(minutes / 60) + " giờ trước";
  return "Đăng ngày " + new Date(timestamp).toLocaleDateString("vi-VN");
}
export function createListingDetailModel(repository: ListingDetailRepository) {
  let state = { id: "", listing: null as PublicListingDetail | null, status: "idle" as "idle" | "loading" | "ready" | "unavailable" | "not-found" | "removed" | "forbidden" | "error", message: "" };
  let generation = 0;
  const listeners = new Set<() => void>();
  const update = (next: Partial<typeof state>) => { state = { ...state, ...next }; listeners.forEach(listener => listener()); };
  const load = async (id: string) => {
    const attempt = ++generation;
    update({ id, listing: null, status: "loading", message: "" });
    try {
      const listing = await repository.get(id);
      if (attempt !== generation || state.id !== id) return;
      if (listing.id !== id) throw new Error("Mismatched listing identity");
      if (listing.lifecycle.status === "REMOVED") { update({ status: "removed", message: "Tin đã được gỡ và không còn hiển thị công khai." }); return; }
      update({ listing, status: "ready" });
    } catch (error) {
      if (attempt !== generation) return;
      const status = error instanceof ListingDetailError ? ({ UNAVAILABLE: "unavailable", NOT_FOUND: "not-found", REMOVED: "removed", FORBIDDEN: "forbidden" } as const)[error.code] : "error";
      const message = status === "unavailable" ? "Chi tiết tin công khai chưa sẵn sàng trong phiên bản này."
        : status === "not-found" ? "Không tìm thấy tin đăng này." : status === "removed" ? "Tin đã được gỡ và không còn hiển thị công khai."
        : status === "forbidden" ? "Bạn không có quyền xem tin này." : "Chưa tải được tin. Kiểm tra kết nối rồi thử lại.";
      update({ listing: null, status, message });
    }
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load,
    async recheck(id: string): Promise<boolean> {
      if (state.id !== id || state.status === "loading") return false;
      await load(id);
      return state.id === id && state.status === "ready" && state.listing?.lifecycle.status === "OPEN";
    },
    reset() { generation++; update({ id: "", listing: null, status: "idle", message: "" }); },
    dispose() { generation++; listeners.clear(); },
  };
}
export type ListingDetailModel = ReturnType<typeof createListingDetailModel>;
