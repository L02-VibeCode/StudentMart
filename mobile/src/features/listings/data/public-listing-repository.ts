import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import { AuthError } from "../../auth/business/auth";
import { featureHttp } from "../../../shared/data/feature-http";
import type { ListingGateway, PublicListing } from "../business/listing-gateway";
export function createPublicListingRepository(origin: string, auth: AuthCoordinator): ListingGateway {
  const http = featureHttp(origin, auth);
  function parse(v: any): PublicListing {
    if (!v || typeof v.id !== "string" || typeof v.title !== "string") throw new AuthError("INVALID_RESPONSE", "Dữ liệu tin đăng chưa hợp lệ.");
    return { id: v.id, title: v.title, description: typeof v.description === "string" ? v.description : "", open: v.lifecycle ? v.lifecycle.status === "OPEN" : true, type: v.type,
      price: v.price, budget: v.budget, category: v.category?.name, area: v.area?.name,
      ownerId: v.owner?.id, images: Array.isArray(v.images) ? v.images.map((i: any) => i.url).filter((u: unknown) => typeof u === "string" && u.startsWith("https://"))
        : typeof v.thumbnailUrl === "string" && v.thumbnailUrl.startsWith("https://") ? [v.thumbnailUrl] : [] };
  }
  return {
    async list(query) { const r = await http.request(`/listings?q=${encodeURIComponent(query)}`); if (!Array.isArray(r.items)) throw new AuthError("INVALID_RESPONSE", "Không tải được tin đăng."); return r.items.map(parse); },
    async get(id) { return parse((await http.request(`/listings/${encodeURIComponent(id)}`)).listing); },
    async checkContact(id, token, signal) { const r = await http.request("/conversations", { listingId: id }, token, signal); if (typeof r.conversation?.id !== "string") throw new AuthError("INVALID_RESPONSE", "Không mở được hội thoại."); return { conversationId: r.conversation.id }; },
    async checkCreate() { /* SessionNavigation already verifies the session. */ },
  };
}
