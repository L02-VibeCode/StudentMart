import { ListingDetailError, type ListingDetailRepository } from "../business/listing-detail-model";
import { parsePublicDetail } from "./public-listing-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `GET /api/v1/listings/{id}` — the public detail projection. Only OPEN listings are
 * returned by the backend; anything else is a 404 and must not be inferred client-side.
 */
export function createListingDetailRepository(origin: string, request: typeof fetch = fetch): ListingDetailRepository {
  const base = origin.replace(/\/$/, "");
  return {
    async get(id) {
      if (!UUID.test(id)) throw new ListingDetailError("NOT_FOUND", "Không tìm thấy tin đăng này.");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let response: Response;
      try {
        response = await request(`${base}/api/v1/listings/${id}`, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (response.status === 404) throw new ListingDetailError("NOT_FOUND", "Không tìm thấy tin đăng này hoặc tin không còn mở.");
      if (response.status === 403) throw new ListingDetailError("FORBIDDEN", "Bạn không có quyền xem tin này.");
      if (!response.ok) throw new Error(`Public detail request failed (${response.status})`);
      const body: unknown = await response.json();
      const listing = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).listing : null;
      return parsePublicDetail(listing, id);
    },
  };
}
