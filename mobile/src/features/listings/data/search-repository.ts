import { HomeUnavailableError } from "../business/home-model";
import type { SearchRepository } from "../business/search-model";
import { createHomeRepository } from "./home-repository";
export function createSearchRepository(origin: string, request: typeof fetch = fetch): SearchRepository {
  return {
    async catalog() {
      const [categories, response] = await Promise.all([createHomeRepository(origin, request).categories(), request(origin.replace(/\/$/, "") + "/api/v1/catalog/areas")]);
      if (!response.ok) throw new Error("Area catalog unavailable");
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("items" in body) || !Array.isArray(body.items)) throw new Error("Invalid area catalog");
      const seen = new Set<string>();
      const areas = body.items.map((raw: unknown) => { const item = raw as Record<string, unknown>; if (!item || typeof item.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id) || typeof item.name !== "string" || !item.name.trim() || seen.has(item.id)) throw new Error("Invalid area"); seen.add(item.id); return { id: item.id, name: item.name }; });
      return { categories, areas };
    },
    async search() { throw new HomeUnavailableError("Public search is pending #48"); },
  };
}
