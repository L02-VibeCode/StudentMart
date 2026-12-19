import { expect, it, vi } from "vitest";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createSessionNavigation } from "../../src/navigation/session-navigation";
import { unavailableListings } from "../../src/features/listings/business/listing-gateway";
import { createSearchModel, emptySearchFilters, filterFields, validateFilterFields, type SearchRepository } from "../../src/features/listings/business/search-model";
import { account, credential, expiresAt, now } from "../support/auth-fixtures";
function fixture() {
  const auth = createAuthCoordinator({ login: vi.fn(async () => ({ account: account(), session: { token: credential().token, expiresAt } })), me: vi.fn(async () => account()), logout: vi.fn(async () => undefined) }, { async read() { return null; }, async write() {}, async clear() {} }, () => now);
  const navigation = createSessionNavigation(auth, unavailableListings);
  const repository: SearchRepository = { catalog: async () => ({ categories: [], areas: [{ id: account().id, name: "KTX" }] }), search: vi.fn(async () => ({ items: [], nextCursor: null })) };
  return { auth, navigation, model: createSearchModel(repository), repository };
}
it("retains SELL, area, price and scroll through Filter apply and Detail Back without reopening the Home intent", async () => {
  const { model, navigation, repository } = fixture();
  const home = { query: "Java", type: "SELL" as const }; model.open(home); navigation.openHomeSearch(home);
  await vi.waitFor(() => expect(model.getSnapshot().status).toBe("ready"));
  navigation.openFilters(); expect(navigation.getSnapshot().route.name).toBe("search-filter");
  model.applyFilters({ ...emptySearchFilters(), type: "SELL", areaId: account().id, min: 100, max: 200 }); navigation.closeFilters();
  await vi.waitFor(() => expect(model.getSnapshot().status).toBe("ready"));
  model.rememberScroll(376); const count = vi.mocked(repository.search).mock.calls.length;
  navigation.openListing(account(2).id); navigation.backFromListing();
  expect(navigation.getSnapshot().route.name).toBe("home-search");
  expect(model.getSnapshot()).toMatchObject({ query: "Java", filters: { type: "SELL", areaId: account().id, min: 100, max: 200 }, scrollOffset: 376 });
  expect(repository.search).toHaveBeenCalledTimes(count); model.dispose(); navigation.dispose();
});
it("cancel and Reset in the temporary filter do not mutate applied filters or send a new request", async () => {
  const { model, navigation, repository } = fixture(); const home = { query: "Book", type: "BUY" as const }; model.open(home); navigation.openHomeSearch(home);
  await vi.waitFor(() => expect(model.getSnapshot().status).toBe("ready")); const count = vi.mocked(repository.search).mock.calls.length;
  navigation.openFilters(); const temporary = filterFields(emptySearchFilters()); temporary.type = "SELL"; temporary.min = "20";
  expect(validateFilterFields(temporary, { categories: [], areas: [] }).filters?.min).toBe(20);
  navigation.closeFilters(); expect(model.getSnapshot().filters.type).toBe("BUY"); expect(model.getSnapshot().query).toBe("Book"); expect(repository.search).toHaveBeenCalledTimes(count);
  model.dispose(); navigation.dispose();
});
it("detail launched from Home goes back to Home and category tab is a public route", () => {
  const { navigation } = fixture(); navigation.openListing(account().id); navigation.backFromListing(); expect(navigation.getSnapshot().route).toEqual({ name: "browse" });
  navigation.categories(); expect(navigation.getSnapshot().route).toEqual({ name: "browse", categories: true }); navigation.dispose();
});
it("gates notifications behind login, resumes the intent after login, and returns to its public origin", async () => {
  const { auth, navigation } = fixture();
  await auth.restore();
  navigation.openHomeSearch({ query: "sách", type: "SELL" });
  await navigation.request({ action: "openNotifications" });
  expect(navigation.getSnapshot().route.name).toBe("login");
  await auth.login({ email: "student@example.edu", password: "password" });
  await vi.waitFor(() => expect(navigation.getSnapshot().route.name).toBe("notifications"));
  navigation.closeNotifications();
  expect(navigation.getSnapshot().route).toMatchObject({ name: "home-search", search: { query: "sách", type: "SELL" } });
  navigation.dispose();
});
