import { HomeUnavailableError, type HomeCategory, type HomeSearchIntent, type PublicListingCard } from "./home-model";
export type SearchType = "ALL" | "SELL" | "BUY" | "EXCHANGE";
export type SearchFilters = { type: SearchType; categoryId: string | null; areaId: string | null; min: number | null; max: number | null };
export type SearchQuery = { query: string; filters: SearchFilters };
export type SearchCatalog = { categories: HomeCategory[]; areas: { id: string; name: string }[] };
export type SearchPage = { items: PublicListingCard[]; nextCursor: string | null; total?: number };
/** Local port for #48. Production does not call a guessed public API. */
export interface SearchRepository { catalog(): Promise<SearchCatalog>; search(query: SearchQuery, cursor: string | null): Promise<SearchPage> }
export const emptySearchFilters = (): SearchFilters => ({ type: "ALL", categoryId: null, areaId: null, min: null, max: null });
export function searchFromHome(intent: HomeSearchIntent): SearchQuery { return { query: intent.query.trim(), filters: { ...emptySearchFilters(), type: intent.type, categoryId: intent.categoryId ?? null } }; }
export function createSearchModel(repository: SearchRepository) {
  let state = { query: "", input: "", filters: emptySearchFilters(), items: [] as PublicListingCard[], status: "idle" as "idle" | "loading" | "ready" | "error" | "unavailable", nextCursor: null as string | null, total: undefined as number | undefined, loadingMore: false, pageError: false, scrollOffset: 0, catalog: { categories: [], areas: [] } as SearchCatalog, catalogStatus: "idle" as "idle" | "loading" | "ready" | "error" };
  let generation = 0, catalogGeneration = 0; const listeners = new Set<() => void>();
  const update = (next: Partial<typeof state>) => { state = { ...state, ...next }; listeners.forEach(fn => fn()); };
  const load = async (append = false) => {
    if (append && (!state.nextCursor || state.loadingMore || state.status !== "ready")) return;
    const n = append ? generation : ++generation, cursor = append ? state.nextCursor : null;
    const query: SearchQuery = { query: state.query, filters: { ...state.filters } };
    update(append ? { loadingMore: true, pageError: false } : { status: "loading", nextCursor: null, loadingMore: false, pageError: false });
    try {
      const page = await repository.search(query, cursor); if (n !== generation) return;
      const seen = new Set<string>();
      const items = (append ? [...state.items, ...page.items] : page.items).filter(item => !seen.has(item.id) && !!seen.add(item.id));
      update({ items, nextCursor: page.nextCursor === cursor ? null : page.nextCursor, total: page.total, status: "ready" });
    } catch (error) { if (n === generation) update(append ? { pageError: true } : { status: error instanceof HomeUnavailableError ? "unavailable" : "error" }); }
    finally { if (n === generation) update({ loadingMore: false }); }
  };
  // minPrice/maxPrice are a SELL-price filter in the API contract; keep other types free of price.
  const normalize = (filters: SearchFilters): SearchFilters => filters.type === "SELL" ? { ...filters } : { ...filters, min: null, max: null };
  const apply = (query: string, filters: SearchFilters) => { update({ query: query.trim().slice(0, 120), input: query.slice(0, 120), filters: normalize(filters), items: [], total: undefined, nextCursor: null, scrollOffset: 0 }); void load(); };
  return {
    getSnapshot: () => state, subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    open(intent: HomeSearchIntent) { const q = searchFromHome(intent); apply(q.query, q.filters); },
    setInput(input: string) { update({ input: input.slice(0, 120) }); }, submit() { apply(state.input, state.filters); }, clearQuery() { apply("", state.filters); },
    applyFilters(filters: SearchFilters) { apply(state.query, filters); }, selectType(type: SearchType) { apply(state.query, { ...state.filters, type }); },
    rememberScroll(scrollOffset: number) { if (Number.isFinite(scrollOffset)) state = { ...state, scrollOffset: Math.max(0, scrollOffset) }; },
    async loadCatalog() { const n = ++catalogGeneration; update({ catalogStatus: "loading" }); try { const catalog = await repository.catalog(); if (n === catalogGeneration) update({ catalog, catalogStatus: "ready" }); } catch { if (n === catalogGeneration) update({ catalogStatus: "error" }); } },
    refresh: () => load(), loadMore: () => load(true), dispose() { generation++; catalogGeneration++; listeners.clear(); },
  };
}
export type SearchModel = ReturnType<typeof createSearchModel>;
export type FilterFields = { type: SearchType; categoryId: string | null; areaId: string | null; min: string; max: string };
export function filterFields(filters: SearchFilters): FilterFields { return { ...filters, min: filters.min === null ? "" : String(filters.min), max: filters.max === null ? "" : String(filters.max) }; }
export function validateFilterFields(fields: FilterFields, catalog: SearchCatalog): { filters?: SearchFilters; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const parse = (field: "min" | "max") => { const text = fields[field].trim(); if (!text) return null; const value = Number(text); if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 0) { errors[field] = "Nhập số nguyên VND không âm, trong giới hạn an toàn."; return null; } return value; };
  const priceAllowed = fields.type === "SELL";
  const min = priceAllowed ? parse("min") : null, max = priceAllowed ? parse("max") : null;
  if (min !== null && max !== null && min > max) errors.max = "Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.";
  if (!["ALL", "SELL", "BUY", "EXCHANGE"].includes(fields.type)) errors.type = "Loại tin không hợp lệ.";
  if (fields.categoryId && !catalog.categories.some(c => c.id === fields.categoryId)) errors.categoryId = "Danh mục không còn hợp lệ. Hãy chọn lại.";
  if (fields.areaId && !catalog.areas.some(c => c.id === fields.areaId)) errors.areaId = "Khu vực không còn hợp lệ. Hãy chọn lại.";
  return Object.keys(errors).length ? { errors } : { errors, filters: { type: fields.type, categoryId: fields.categoryId, areaId: fields.areaId, min, max } };
}
