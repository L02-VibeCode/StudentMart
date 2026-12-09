import type { SearchRepository } from "../business/search-model";
import { createHomeRepository } from "./home-repository";
import { fetchPublicJson, parseLookup, parsePublicListingPage } from "./public-listing-api";

/**
 * T07 scope: catalog lookups and keyword search on `GET /api/v1/listings`.
 * Filter query parameters (type/category/area/price) are added by T08, stacked on this branch.
 */
export function createSearchRepository(origin: string, request: typeof fetch = fetch): SearchRepository {
  const base = origin.replace(/\/$/, "");
  return {
    async catalog() {
      const [categories, areaBody] = await Promise.all([
        createHomeRepository(origin, request).categories(),
        fetchPublicJson(request, base + "/api/v1/catalog/areas"),
      ]);
      if (!areaBody || typeof areaBody !== "object" || !("items" in areaBody) || !Array.isArray(areaBody.items)) throw new Error("Invalid area catalog");
      const seen = new Set<string>();
      const areas = areaBody.items.map((raw: unknown) => {
        const area = parseLookup(raw);
        if (seen.has(area.id)) throw new Error("Invalid area");
        seen.add(area.id);
        return { id: area.id, name: area.name };
      });
      return { categories, areas };
    },
    async search(query, cursor) {
      const params = new URLSearchParams({ limit: "20" });
      const term = query.query.trim();
      if (term) params.set("q", term);
      if (cursor) params.set("cursor", cursor);
      const body = await fetchPublicJson(request, `${base}/api/v1/listings?${params.toString()}`);
      return parsePublicListingPage(body);
    },
  };
}
