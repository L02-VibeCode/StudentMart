import { HomeScreen } from "./src/features/listings/presentation/home-screen";
import { SearchScreen } from "./src/features/listings/presentation/search-screen";
import { FilterScreen } from "./src/features/listings/presentation/filter-screen";
import { createSearchModel } from "./src/features/listings/business/search-model";
import { createSearchRepository } from "./src/features/listings/data/search-repository";
import type { HomeSearchIntent } from "./src/features/listings/business/home-model";
import { ListingDetailScreen } from "./src/features/listings/presentation/listing-detail-screen";
import { createListingDetailModel } from "./src/features/listings/business/listing-detail-model";
import { createListingDetailRepository } from "./src/features/listings/data/listing-detail-repository";
import { createHomeModel } from "./src/features/listings/business/home-model";
import { createHomeRepository } from "./src/features/listings/data/home-repository";
import { createNativeListingDraftStore } from "./src/features/listings/data/native-listing-draft-store";
import { createListingDraftBinding, serializeDraftStore } from "./src/features/listings/business/listing-draft-binding";
import { createListingManageRepository } from "./src/features/listings/data/listing-manage-repository";
import { createMyListingsModel } from "./src/features/listings/business/my-listings-model";
import { createListingEditModel, createListingActionsModel } from "./src/features/listings/business/listing-edit-model";
import { MyListingsScreen } from "./src/features/listings/presentation/my-listings-screen";
import { ListingEditScreen } from "./src/features/listings/presentation/listing-edit-screen";
import { ManageListingScreen } from "./src/features/listings/presentation/manage-listing-screen";
import { randomUUID } from "expo-crypto";
import { createListingCreateRepository } from "./src/features/listings/data/listing-create-repository";
import { createListingCreateModel } from "./src/features/listings/business/listing-create-model";
import { ListingComposeScreen } from "./src/features/listings/presentation/listing-compose-screen";
import { OwnListingScreen } from "./src/features/listings/presentation/own-listing-screen";
import { ListingMediaPicker } from "./src/features/listings/presentation/listing-media-picker";
import { createListingMediaModel } from "./src/features/listings/business/listing-media-model";
import { createNativeListingMediaRepository, pickListingImages } from "./src/features/listings/data/native-listing-media";
import { createAvatarModel } from "./src/features/profile/business/avatar-model";
import { createNativeAvatarRepository } from "./src/features/profile/data/native-avatar-repository";
import { pickAvatar } from "./src/features/profile/data/native-image-picker";
import { ProfileEditScreen } from "./src/features/profile/presentation/profile-edit-screen";
import { SchoolVerificationScreen } from "./src/features/profile/presentation/school-verification-screen";
import { createProfileEditModel } from "./src/features/profile/business/profile-edit-model";
import { createProfileEditRepository } from "./src/features/profile/data/profile-edit-repository";
import { StatusBar } from "expo-status-bar";
import { useEffect, useSyncExternalStore } from "react";
import { ActivityIndicator, AppState, BackHandler } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { API_URL } from "./src/shared/config/env";
import { createRegistrationApi } from "./src/features/auth/data/registration-api";
import { RegisterScreen } from "./src/features/auth/presentation/register-screen";
import { LoginScreen } from "./src/features/auth/presentation/login-screen";
import { createAuthApi } from "./src/features/auth/data/auth-api";
import { credentialStore } from "./src/features/auth/data/native-credential-store";
import { createAuthCoordinator } from "./src/features/auth/business/auth-coordinator";
import { AccountScreen } from "./src/features/profile/presentation/account-screen";
import { AuthRecoveryScreen } from "./src/features/auth/presentation/auth-recovery-screen";
import { AuthButton, AuthLayout } from "./src/features/auth/presentation/auth-components";
import { createSessionNavigation } from "./src/navigation/session-navigation";
import { featureHttp } from "./src/shared/data/feature-http";
import { InboxNavigationContext } from "./src/features/listings/presentation/bottom-navigation";
import { createChatRepository } from "./src/features/chat/data/chat-repository";
import { InboxScreen, ConversationScreen } from "./src/features/chat/presentation/chat-screens";

import { AuthError, type LoginInput } from "./src/features/auth/business/auth";
import { createAccountLogoutResources } from "./src/features/auth/business/account-logout-resources";
import { createProfileRepository } from "./src/features/profile/data/profile-repository";
import { createProfileModel } from "./src/features/profile/business/profile-model";

const home = createHomeModel(createHomeRepository(API_URL));
const search = createSearchModel(createSearchRepository(API_URL));
const detailRepository = createListingDetailRepository(API_URL);
const detail = createListingDetailModel(detailRepository);
const register = createRegistrationApi(API_URL);
// Future account-scoped cache/chat/push adapters register here; public data stays outside this registry.
const accountResources = createAccountLogoutResources();
const auth = createAuthCoordinator(createAuthApi(API_URL), credentialStore, Date.now, accountResources);
const listingCreateRepository = createListingCreateRepository(API_URL, auth);
const chatHttp = featureHttp(API_URL, auth);
const chat = createChatRepository(API_URL, auth);
// The session is checked by runPrivate; catalog availability is real, not a fake create success.
// Contact intent re-reads the public listing before opening the contract-backed conversation.
const navigation = createSessionNavigation(auth, {
  async list() { throw new AuthError("DOMAIN_UNAVAILABLE", "Danh sách tin đăng chưa sẵn sàng."); },
  async get(id) {
    const listing = await detailRepository.get(id);
    return { id: listing.id, title: listing.title, description: listing.description, open: listing.lifecycle.status === "OPEN" };
  },
  async checkContact(id, token, signal) {
    const result = await chatHttp.request("/conversations", { listingId: id }, token, signal);
    const conversationId = result?.conversation?.id;
    if (typeof conversationId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conversationId)) throw new AuthError("INVALID_RESPONSE", "Không mở được hội thoại.");
    return { conversationId };
  },
  async checkCreate() { await listingCreateRepository.catalog(); },
});
function openSearch(intent:HomeSearchIntent) {search.open(intent);navigation.openHomeSearch(intent);}
const avatar = createAvatarModel(createNativeAvatarRepository(API_URL, auth), auth, pickAvatar);
const profileEdit = createProfileEditModel(createProfileEditRepository(API_URL, auth), auth);
const listingMedia = createListingMediaModel(createNativeListingMediaRepository(API_URL, auth), auth, pickListingImages);
const editMedia = createListingMediaModel(createNativeListingMediaRepository(API_URL, auth), auth, pickListingImages);
const listingManageRepository=createListingManageRepository(API_URL,auth);
const myListings=createMyListingsModel(listingManageRepository,auth);
const listingEdit=createListingEditModel(listingManageRepository,listingCreateRepository.catalog,auth,editMedia,randomUUID);
const listingActions=createListingActionsModel(listingManageRepository,auth,randomUUID);
const listingCreate = createListingCreateModel(listingCreateRepository, auth, listingMedia, randomUUID);
const draftStore = serializeDraftStore(createNativeListingDraftStore());
const createDraft = createListingDraftBinding(draftStore, auth, "create", listingCreate, listingMedia);
accountResources.register({ clearPrivate: accountId => draftStore.clearAccount(accountId) });
const manageModels = new Map<string, ReturnType<typeof createListingActionsModel>>();
const editModels = new Map<string, {model: ReturnType<typeof createListingEditModel>; media: ReturnType<typeof createListingMediaModel>; draft: ReturnType<typeof createListingDraftBinding>}>();
function manageFor(id:string) { let model=manageModels.get(id); if(!model){model=createListingActionsModel(listingManageRepository,auth,randomUUID);manageModels.set(id,model);}return model; }
function editFor(id:string) {
 let value=editModels.get(id);
 if(!value){
  const media=createListingMediaModel(createNativeListingMediaRepository(API_URL,auth),auth,pickListingImages);
  const model=createListingEditModel(listingManageRepository,listingCreateRepository.catalog,auth,media,randomUUID);
  value={media,model,draft:createListingDraftBinding(draftStore,auth,"edit-"+id,model,media)};editModels.set(id,value);
 }
 return value;
}
const profile = createProfileModel(createProfileRepository(auth), auth);
accountResources.register({ async clearPrivate() { profile.reset(); profileEdit.reset(); avatar.reset(); listingMedia.reset(); listingCreate.reset(); editMedia.reset(); myListings.reset(); listingEdit.reset(); listingActions.reset(); manageModels.forEach(m=>m.dispose());manageModels.clear();editModels.forEach(v=>{v.draft.dispose();v.model.dispose();v.media.dispose();});editModels.clear(); } });

async function cancelLogin() {
  const pendingLogin = auth.getSnapshot().status === "guest" && auth.getSnapshot().busy;
  navigation.cancelLogin();
  if (pendingLogin) await auth.endSession();
}
async function login(input: LoginInput) {
  const hadIntent = navigation.getSnapshot().intent !== null;
  const loginEpoch = auth.getSnapshot().epoch + 1;
  await auth.login(input);
  if (!hadIntent && auth.getSnapshot().status === "authenticated" && auth.getSnapshot().epoch === loginEpoch) await navigation.request({ action: "openPrivateProfile" });
}

export default function App() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const nav = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot);
  useEffect(() => { void auth.restore(); }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", next => {
      // Guest forms have no credential to revalidate; keep autofill/background transitions from discarding them.
      if (next === "active" && ["inbox", "conversation", "profile-edit", "listing-media", "compose", "listing-edit"].includes(navigation.getSnapshot().route.name) && auth.getSnapshot().status === "authenticated") {
        // Revalidate without replacing the epoch/draft when the system image picker returns.
        void auth.runPrivate(async () => undefined).catch(() => undefined);
      } else if (next === "active" && auth.getSnapshot().status !== "guest") void auth.restore({ force: true });
    });
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      const route = navigation.getSnapshot().route.name;
      if (["login", "register"].includes(route)) { void cancelLogin(); return true; }
      if (route === "profile-edit" || route === "compose" || route === "listing-edit") return true;
      if (route === "conversation") { navigation.inbox(); return true; }
      if (["profile-verification"].includes(route)) { void navigation.request({ action: "openPrivateProfile" }); return true; }
      if (route === "search-filter") { navigation.closeFilters(); return true; }
      if (route === "listing") { navigation.backFromListing(); return true; }
      if (route !== "browse") { navigation.browse(); return true; }
      return false;
    });
    return () => { subscription.remove(); back.remove(); };
  }, []);
  const route = nav.route;
  let screen;
  if (state.status === "checking" || (route.name === "recovery" && state.status !== "guest" && state.status !== "authenticated")) {
    screen = <AuthRecoveryScreen state={state} auth={auth} onBrowse={navigation.browse} />;
  } else if (nav.resuming) {
    screen = <AuthLayout title="Đang xác nhận quyền truy cập" subtitle="Kiểm tra lại phiên và ngữ cảnh trước khi tiếp tục."><ActivityIndicator /><AuthButton label="Hủy, quay lại" onPress={navigation.cancelLogin} /></AuthLayout>;
  } else if (route.name === "inbox" && state.status === "authenticated" && state.account) {
    screen = <InboxScreen key={`${state.account.id}:${state.epoch}`} repository={chat} onOpen={navigation.conversation} onBack={navigation.browse} />;
  } else if (route.name === "conversation" && state.status === "authenticated" && state.account) {
    screen = <ConversationScreen key={`${state.account.id}:${state.epoch}:${route.conversationId}`} id={route.conversationId} accountId={state.account.id} repository={chat} onBack={navigation.inbox} />;
  } else if (route.name === "profile" && state.status === "authenticated" && state.account) {
    screen = <AccountScreen key={state.account.id} model={profile} onBrowse={navigation.browse}
      onCategories={navigation.categories} onCreate={()=>{void navigation.request({action:"createListing"});}}
      onProfile={()=>{void navigation.request({action:"openPrivateProfile"});}}
      onMyListings={()=>{void navigation.request({action:"openMyListings"});}} onEdit={() => navigation.profileDestination("edit")} onVerify={() => navigation.profileDestination("verification")}
      onEndSession={async () => { navigation.resetForLogout(); await auth.endSession(); }} />;
  } else if (route.name === "listing-media" && state.status === "authenticated") {
    screen = <AuthLayout title="Chuẩn bị ảnh tin đăng" subtitle="Ảnh tải lên được giữ tối đa 24 giờ khi chưa gắn tin. Chức năng đăng tin đang được triển khai riêng; đây chưa phải tin đã đăng."><ListingMediaPicker model={listingMedia} /><AuthButton label="Quay về hồ sơ" onPress={() => { void navigation.request({ action: "openPrivateProfile" }); }} /></AuthLayout>;
  } else if (route.name === "profile-edit" && state.status === "authenticated") {
    screen = <ProfileEditScreen key={state.account?.id} model={profileEdit} avatar={avatar}
      onBack={() => { void navigation.request({ action: "openPrivateProfile" }); }}
      onHome={navigation.browse} onCategories={navigation.categories}
      onCreate={()=>{void navigation.request({action:"createListing"});}}
      onProfile={()=>{void navigation.request({action:"openPrivateProfile"});}} />;
  } else if (["profile-verification"].includes(route.name) && state.status === "authenticated" && state.account) {
    screen = <SchoolVerificationScreen verified={state.account.schoolVerification.status === "VERIFIED"}
      onBack={() => { void navigation.request({ action: "openPrivateProfile" }); }}
      onHome={navigation.browse} onCategories={navigation.categories}
      onCreate={()=>{void navigation.request({action:"createListing"});}}
      onProfile={()=>{void navigation.request({action:"openPrivateProfile"});}} />;
  } else if (route.name === "compose" && state.status === "authenticated") {
    screen = <ListingComposeScreen model={listingCreate} media={listingMedia} draftBinding={createDraft} onBack={navigation.browse} onCreated={navigation.ownListing} />;
  } else if (route.name === "own-listing" && state.status === "authenticated") {
    screen = <ManageListingScreen key={route.listingId} id={route.listingId} model={manageFor(route.listingId)} onEdit={navigation.editListing} onBack={() => { void navigation.request({action:"openMyListings"}); }} />;
  } else if(route.name === "my-listings" && state.status === "authenticated") {
 screen=<MyListingsScreen model={myListings} onOpen={navigation.ownListing} onCreate={()=>{void navigation.request({action:"createListing"});}} onBack={navigation.browse}/>;
 } else if(route.name === "listing-edit" && state.status === "authenticated") {
 screen=<ListingEditScreen id={route.listingId} model={editFor(route.listingId).model} media={editFor(route.listingId).media} draftBinding={editFor(route.listingId).draft} onBack={()=>navigation.ownListing(route.listingId)} onSaved={id=>{myListings.reset();navigation.ownListing(id);}}/>;
 } else if (route.name === "register") {
    screen = <RegisterScreen register={register} onRegistered={email => navigation.login(email, true)} onLogin={() => navigation.login()} />;
  } else if (route.name === "login") {
    screen = <LoginScreen key={`${route.email}:${route.created}`} email={route.email} created={route.created} login={login} notice={nav.message || state.message} onRegister={navigation.register} onCancel={() => { void cancelLogin(); }} />;
  } else if(route.name === "home-search") {
    screen=<SearchScreen model={search} onBack={navigation.browse} onFilter={navigation.openFilters} onListing={navigation.openListing} onHome={navigation.browse} onCategories={navigation.categories} onCreate={()=>{void navigation.request({action:"createListing"});}} onProfile={()=>{void navigation.request({action:"openPrivateProfile"});}}/>;
  } else if(route.name === "search-filter") {
    screen=<FilterScreen model={search} onBack={navigation.closeFilters} onApply={filters=>{search.applyFilters(filters);navigation.closeFilters();}}/>;
  } else if (route.name === "listing") {
    screen = <ListingDetailScreen id={route.listingId} model={detail} viewerId={state.status==="authenticated"?state.account?.id??null:null} onBack={navigation.backFromListing} onManage={navigation.ownListing} onContact={id=>{void navigation.request({action:"contactListing",listingId:id});}} message={nav.message}/>;
  } else {
    screen = <HomeScreen model={home} showCategories={route.name==="browse"&&route.categories} onSearch={openSearch} onListing={navigation.openListing} onCreate={() => { void navigation.request({ action: "createListing" }); }} onProfile={() => { void navigation.request({ action: "openPrivateProfile" }); }} message={nav.message || state.message} />;
  }
  return <SafeAreaProvider>
    <StatusBar style="dark" />
    <InboxNavigationContext.Provider value={() => { void navigation.request({ action: "openInbox" }); }}>
      {screen}
    </InboxNavigationContext.Provider>
  </SafeAreaProvider>;
}
