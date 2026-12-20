import type { HomeSearchIntent } from "../features/listings/business/home-model";
import { AuthError } from "../features/auth/business/auth";
import type { AuthCoordinator } from "../features/auth/business/auth-coordinator";
import type { ListingGateway } from "../features/listings/business/listing-gateway";

export type ReturnIntent = { action: "contactListing"; listingId: string } | { action: "createListing" } | { action: "openPrivateProfile" } | { action: "openMyListings" } | { action: "openInbox" } | { action: "openNotifications" };
export type Route = {name:"search-filter"} | { name: "home-search"; search:HomeSearchIntent } | { name: "browse"; categories?:boolean } | { name: "listing"; listingId: string; contactReady?: boolean }
  | { name: "my-listings" } | { name: "listing-edit"; listingId:string } | { name: "own-listing"; listingId: string } | { name: "listing-media" } | { name: "compose" } | { name: "profile" } | { name: "profile-edit" } | { name: "profile-verification" } | { name: "notifications" } | { name: "recovery" }
  | { name: "inbox" } | { name: "conversation"; conversationId: string }
  | { name: "login"; email: string; created: boolean } | { name: "register" };
const publicOrigin = (route: Route): Route => route.name === "listing" ? { name: "listing", listingId: route.listingId } : route.name === "home-search" ? route : { name: "browse" };

export function parseIntent(value: unknown): ReturnIntent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const intent = value as Record<string, unknown>;
  if (intent.action === "contactListing" && typeof intent.listingId === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(intent.listingId)
    && Object.keys(intent).length === 2) return { action: "contactListing", listingId: intent.listingId };
  if (typeof intent.action === "string" && ["createListing", "openPrivateProfile", "openMyListings", "openInbox", "openNotifications"].includes(intent.action) && Object.keys(intent).length === 1) return { action: intent.action as "createListing" | "openPrivateProfile" | "openMyListings" | "openInbox" | "openNotifications" };
  return null;
}

export function createSessionNavigation(auth: AuthCoordinator, listings: ListingGateway) {
  let state: { route: Route; intent: ReturnIntent | null; resuming: boolean; message: string } = { route: { name: "browse" }, intent: null, resuming: false, message: "" };
  let origin: Route = { name: "browse" };
  let listingOrigin: Route = {name:"browse"};
  let searchOrigin: Route = {name:"browse"};
  let generation = 0;
  let contactLease: { epoch: number; accountId: string } | null = null;
  let observedAuthEpoch = auth.getSnapshot().epoch;
  const listeners = new Set<() => void>();
  function update(next: Partial<typeof state>) { state = { ...state, ...next }; listeners.forEach(listener => listener()); }
  async function resume() {
    const intent = state.intent;
    if (!intent || state.resuming || auth.getSnapshot().status !== "authenticated" || auth.getSnapshot().busy) return;
    const attempt = ++generation;
    update({ resuming: true, message: "" });
    let conversationId: string | undefined;
    try {
      await auth.runPrivate(async (token, signal) => {
        if (intent.action === "contactListing") {
          const listing = await listings.get(intent.listingId);
          if (signal.aborted) throw new AuthError("STALE_SESSION", "Phiên sử dụng đã thay đổi.");
          if (listing.id !== intent.listingId || !listing.open) throw new AuthError("LISTING_UNAVAILABLE", "Tin không còn mở để liên hệ.");
          const contact = await listings.checkContact(intent.listingId, token, signal);
          conversationId = contact?.conversationId;
        } else if (intent.action === "createListing") await listings.checkCreate(token, signal);
      });
      if (attempt !== generation) return;
      const route: Route = intent.action === "contactListing" ? conversationId ? { name: "conversation", conversationId } : { name: "listing", listingId: intent.listingId, contactReady: true }
        : intent.action === "createListing" ? { name: "compose" } : intent.action === "openMyListings" ? { name: "my-listings" }
          : intent.action === "openInbox" ? { name: "inbox" }
            : intent.action === "openNotifications" ? { name: "notifications" } : { name: "profile" };
      const actor = auth.getSnapshot();
      contactLease = route.name === "listing" && actor.account ? { epoch: actor.epoch, accountId: actor.account.id } : null;
      update({ route, intent: null });
    } catch (error) {
      if (attempt !== generation) return;
      const code = error instanceof AuthError ? error.code : "UNAVAILABLE";
      const status = auth.getSnapshot().status;
      if (status === "guest" && ["UNAUTHENTICATED", "SESSION_EXPIRED"].includes(code)) {
        update({ route: { name: "login", email: "", created: false }, message: "Vui lòng đăng nhập lại để tiếp tục." });
      } else if (["restricted", "blocked", "offline"].includes(status)) {
        update({ route: { name: "recovery" }, message: error instanceof AuthError ? error.message : "Chưa thể xác nhận quyền." });
      } else {
        update({ route: origin, intent: null, message: error instanceof AuthError ? error.message : "Chưa thể tiếp tục thao tác. Vui lòng thử lại." });
      }
    } finally { if (attempt === generation) update({ resuming: false }); }
  }
  const unsubscribe = auth.subscribe(() => {
    const current = auth.getSnapshot();
    if (current.epoch !== observedAuthEpoch) {
      observedAuthEpoch = current.epoch;
      if (state.resuming) { generation++; update({ resuming: false }); }
    }
    if (state.route.name === "listing" && state.route.contactReady
      && (current.status !== "authenticated" || current.epoch !== contactLease?.epoch || current.account?.id !== contactLease?.accountId)) {
      contactLease = null;
      update({ route: { name: "listing", listingId: state.route.listingId } });
    }
    if (current.status === "authenticated") {
      if (state.intent && !current.busy) void resume();
    } else if (current.status === "guest" && !current.busy && state.route.name !== "login" && state.intent) {
      update({ route: { name: "login", email: "", created: false } });
    } else if (["restricted", "offline", "blocked"].includes(current.status) && !current.busy && state.intent) {
      update({ route: { name: "recovery" } });
    } else if (["inbox", "conversation", "profile", "profile-edit", "profile-verification", "listing-media", "compose", "own-listing", "my-listings", "listing-edit", "notifications"].includes(state.route.name)) {
      generation++;
      update({ intent: state.route.name === "compose" ? { action: "createListing" } : ["inbox", "conversation"].includes(state.route.name) ? { action: "openInbox" } : state.route.name === "notifications" ? { action: "openNotifications" } : { action: "openPrivateProfile" },
        route: current.status === "guest" ? { name: "login", email: "", created: false } : { name: "recovery" }, resuming: false });
    }
  });
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async request(value: unknown) {
      if (state.resuming) return;
      const intent = parseIntent(value);
      if (!intent) { update({ message: "Không thể tiếp tục hành động này." }); return; }
      origin = intent.action === "contactListing" ? { name: "listing", listingId: intent.listingId } : publicOrigin(state.route);
      const current = auth.getSnapshot();
      update({ intent, message: "", route: current.status === "authenticated" ? state.route : current.status === "guest"
        ? { name: "login", email: "", created: false } : { name: "recovery" } });
      await resume();
    },
    openListing(id: string) { if (!parseIntent({ action: "contactListing", listingId: id })) return; listingOrigin=publicOrigin(state.route); generation++; update({ route: { name: "listing", listingId: id }, intent: null, resuming: false, message: "" }); },
    openHomeSearch(search:HomeSearchIntent) {
      if(!search || typeof search.query!=="string" || !["ALL","SELL","BUY","EXCHANGE"].includes(search.type) || search.query.length>120
        || (search.categoryId!==undefined && (typeof search.categoryId!=="string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search.categoryId)))
        || (search.categoryName!==undefined && (typeof search.categoryName!=="string" || search.categoryName.length>200)))return;
      const intent:HomeSearchIntent={query:search.query.trim(),type:search.type,...(search.categoryId?{categoryId:search.categoryId,categoryName:search.categoryName}: {})};
      generation++; update({route:{name:"home-search",search:intent},intent:null,resuming:false,message:""});
    },
    openFilters() { if(state.route.name!=="home-search")return;searchOrigin=state.route;generation++;update({route:{name:"search-filter"},message:""}); },
    closeFilters() { generation++;update({route:searchOrigin,message:""}); },
    backFromListing() { generation++;update({route:listingOrigin,intent:null,resuming:false,message:""}); },
    categories() {generation++;update({route:{name:"browse",categories:true},intent:null,resuming:false,message:""});},
    browse() { generation++; update({ route: { name: "browse" }, intent: null, resuming: false, message: "" }); },
    resetForLogout() { generation++; origin = { name: "browse" }; contactLease = null; update({ route: { name: "browse" }, intent: null, resuming: false, message: "" }); },
    login(email = "", created = false) { if (!state.intent) origin = publicOrigin(state.route); update({ route: { name: "login", email, created }, message: "" }); },
    register() { update({ route: { name: "register" }, message: "" }); },
    cancelLogin() { generation++; update({ route: origin, intent: null, resuming: false, message: "" }); },
    recovery() { update({ route: { name: "recovery" } }); },
    inbox() { if (auth.getSnapshot().status !== "authenticated") return; generation++; update({ route: { name: "inbox" }, intent: null, resuming: false, message: "" }); },
    conversation(id: string) { if (auth.getSnapshot().status !== "authenticated" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return; generation++; update({ route: { name: "conversation", conversationId: id }, intent: null, resuming: false, message: "" }); },
    editListing(id:string) { if(auth.getSnapshot().status!=="authenticated" || !parseIntent({action:"contactListing",listingId:id}))return; generation++; update({route:{name:"listing-edit",listingId:id},intent:null,resuming:false,message:""}); },
    ownListing(id: string) { if (auth.getSnapshot().status !== "authenticated" || !parseIntent({ action: "contactListing", listingId: id })) return; generation++; update({ route: { name: "own-listing", listingId: id }, intent: null, resuming: false, message: "" }); },
    listingMedia() { if (auth.getSnapshot().status !== "authenticated") return; generation++; update({ route: { name: "listing-media" }, intent: null, resuming: false, message: "" }); },
    profileDestination(destination: "edit" | "verification") {
      if (auth.getSnapshot().status !== "authenticated" || state.route.name !== "profile") return;
      generation++;
      update({ route: { name: destination === "edit" ? "profile-edit" : "profile-verification" }, intent: null, resuming: false, message: "" });
    },
    closeNotifications() { generation++; update({ route: origin, intent: null, resuming: false, message: "" }); },
    dispose() { generation++; unsubscribe(); listeners.clear(); },
  };
}

export type SessionNavigation = ReturnType<typeof createSessionNavigation>;
