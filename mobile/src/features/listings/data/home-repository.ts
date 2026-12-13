import type { HomeCategory, HomeRepository } from "../business/home-model";
import { fetchPublicJson, parsePublicListingPage } from "./public-listing-api";

/** Catalog and the public listing feed, both guest-readable on the real backend. */
export function createHomeRepository(origin: string, request: typeof fetch = fetch): HomeRepository {
  const base = origin.replace(/\/$/, "");
  return {
    async categories() {
      const response = await request(base + "/api/v1/catalog/listing-categories", { headers: { Accept: "application/json" }, cache: "no-store" });
      if (!response.ok) throw new Error("Catalog unavailable");
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("items" in body) || !Array.isArray(body.items)) throw new Error("Invalid catalog");
      const seen = new Set<string>(), codes = new Set<string>();
      return body.items.map((value: unknown): HomeCategory => {
        if (!value || typeof value !== "object") throw new Error("Invalid category");
        const v = value as Record<string, unknown>;
        if (typeof v.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.id) || typeof v.code !== "string" || !v.code.trim() || codes.has(v.code) || typeof v.name !== "string" || !v.name.trim() || seen.has(v.id)) throw new Error("Invalid category");
        seen.add(v.id); codes.add(v.code); return { id: v.id.toLowerCase(), code: v.code, name: v.name };
      });
    },
    async feed({ type, cursor }) {
      const params = new URLSearchParams({ type, limit: "20" });
      if (cursor) params.set("cursor", cursor);
      const body = await fetchPublicJson(request, `${base}/api/v1/listings?${params.toString()}`);
      return parsePublicListingPage(body, type);
    },
  };
}
