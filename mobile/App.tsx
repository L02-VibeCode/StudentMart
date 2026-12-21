import { HomeScreen } from "./src/features/listings/presentation/home-screen";
import { CategoriesScreen } from "./src/features/listings/presentation/categories-screen";
import { SearchScreen } from "./src/features/listings/presentation/search-screen";
import { FilterScreen } from "./src/features/listings/presentation/filter-screen";
import { createSearchModel } from "./src/features/listings/business/search-model";
import { createSearchRepository } from "./src/features/listings/data/search-repository";
import type { HomeSearchIntent } from "./src/features/listings/business/home-model";
import { ListingDetailScreen } from "./src/features/listings/presentation/listing-detail-screen";
import { createListingDetailModel, detailAmount, type PublicListingDetail } from "./src/features/listings/business/listing-detail-model";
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
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, AppState, BackHandler, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { API_URL } from "./src/shared/config/env";
import { createAnalyticsClient } from "./src/shared/analytics/analytics-client";
import { AppErrorBoundary } from "./src/shared/analytics/app-error-boundary";
import { createRegistrationApi, createRegistrationOtpApi } from "./src/features/auth/data/registration-api";
import { RegisterScreen } from "./src/features/auth/presentation/register-screen";
import { LoginScreen } from "./src/features/auth/presentation/login-screen";
import { ForgotPasswordScreen } from "./src/features/auth/presentation/forgot-password-screen";
import { ChangePasswordScreen } from "./src/features/auth/presentation/change-password-screen";
import { createPasswordApi } from "./src/features/auth/data/password-api";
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
import { createSchoolVerificationModel } from "./src/features/profile/business/school-verification";
import { createSchoolVerificationRepository } from "./src/features/profile/data/school-verification-repository";
import { createPublicUserRepository } from "./src/features/profile/data/public-user-repository";
import { createModerationModel } from "./src/features/moderation/business/moderation";
import { createModerationRepository } from "./src/features/moderation/data/moderation-repository";
import { NotificationsScreen } from "./src/features/notifications/presentation/notifications-screen";
import { createNotificationsModel } from "./src/features/notifications/business/notifications";
import { createNotificationsRepository } from "./src/features/notifications/data/notifications-repository";
import { registerForPushNotifications, subscribePushResponses } from "./src/features/notifications/data/push-notifications";
import { ReportScreen, type ReportTarget } from "./src/features/safety/presentation/report-screen";
import { UserProfileScreen, type PublicUserTarget } from "./src/features/safety/presentation/user-profile-screen";
import { BlockedUsersScreen } from "./src/features/safety/presentation/blocked-users-screen";
import { NotificationSettingsScreen } from "./src/features/safety/presentation/notification-settings-screen";

const home = createHomeModel(createHomeRepository(API_URL));
const publicUserRepository = createPublicUserRepository(API_URL);
const search = createSearchModel(createSearchRepository(API_URL));
const detailRepository = createListingDetailRepository(API_URL);
const detail = createListingDetailModel(detailRepository);
const register = createRegistrationApi(API_URL);
const registrationOtp = createRegistrationOtpApi(API_URL);
const accountResources = createAccountLogoutResources();
const auth = createAuthCoordinator(createAuthApi(API_URL), credentialStore, Date.now, accountResources);
const analytics = createAnalyticsClient({
  apiOrigin: API_URL,
  platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web",
  appVersion: "0.1.0",
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
const passwordApi = createPasswordApi(API_URL, auth);
const notificationsRepository = createNotificationsRepository(API_URL, auth);
const loadNotificationPreferences = () => notificationsRepository.getPreferences!();
const saveNotificationPreferences = (patch: Partial<{ messages: boolean; listings: boolean; account: boolean }>) =>
  notificationsRepository.updatePreferences!(patch);
const notificationModels = new Map<string, ReturnType<typeof createNotificationsModel>>();
function notificationsFor(accountId: string, epoch: number) {
  const key = `${accountId}:${epoch}`;
  let model = notificationModels.get(key);
  if (!model) { model = createNotificationsModel(notificationsRepository); notificationModels.set(key, model); }
  return model;
}
function disposeNotificationModels(accountId?: string) {
  for (const [key, model] of notificationModels) {
    if (!accountId || key.startsWith(`${accountId}:`)) { model.dispose(); notificationModels.delete(key); }
  }
}
const listingCreateRepository = createListingCreateRepository(API_URL, auth);
const chatHttp = featureHttp(API_URL, auth);
const chat = createChatRepository(API_URL, auth);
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

function openSearch(intent: HomeSearchIntent) {
  analytics.track("SEARCH_PERFORMED", "home", {
    type: intent.type,
    hasQuery: !!intent.query.trim(),
  });
  search.open(intent);
  navigation.openHomeSearch(intent);
}

const avatar = createAvatarModel(createNativeAvatarRepository(API_URL, auth), auth, pickAvatar);
const profileEdit = createProfileEditModel(createProfileEditRepository(API_URL, auth), auth);
const listingMedia = createListingMediaModel(createNativeListingMediaRepository(API_URL, auth), auth, pickListingImages);
const editMedia = createListingMediaModel(createNativeListingMediaRepository(API_URL, auth), auth, pickListingImages);
const listingManageRepository = createListingManageRepository(API_URL, auth);
const myListings = createMyListingsModel(listingManageRepository, auth);
const listingEdit = createListingEditModel(listingManageRepository, listingCreateRepository.catalog, auth, editMedia, randomUUID);
const listingActions = createListingActionsModel(listingManageRepository, auth, randomUUID);
const listingCreate = createListingCreateModel(listingCreateRepository, auth, listingMedia, randomUUID);
const draftStore = serializeDraftStore(createNativeListingDraftStore());
const createDraft = createListingDraftBinding(draftStore, auth, "create", listingCreate, listingMedia);
accountResources.register({ clearPrivate: accountId => draftStore.clearAccount(accountId) });

const manageModels = new Map<string, ReturnType<typeof createListingActionsModel>>();
const editModels = new Map<string, { model: ReturnType<typeof createListingEditModel>; media: ReturnType<typeof createListingMediaModel>; draft: ReturnType<typeof createListingDraftBinding> }>();

function manageFor(id: string) {
  let model = manageModels.get(id);
  if (!model) {
    model = createListingActionsModel(listingManageRepository, auth, randomUUID);
    manageModels.set(id, model);
  }
  return model;
}

function editFor(id: string) {
  let value = editModels.get(id);
  if (!value) {
    const media = createListingMediaModel(createNativeListingMediaRepository(API_URL, auth), auth, pickListingImages);
    const model = createListingEditModel(listingManageRepository, listingCreateRepository.catalog, auth, media, randomUUID);
    value = { media, model, draft: createListingDraftBinding(draftStore, auth, "edit-" + id, model, media) };
    editModels.set(id, value);
  }
  return value;
}

const profile = createProfileModel(createProfileRepository(auth), auth);
const schoolVerification = createSchoolVerificationModel(
  createSchoolVerificationRepository(API_URL, auth),
  auth,
  () => {
    void auth.restore({ force: true });
    void profile.load();
  },
);
const moderation = createModerationModel(createModerationRepository(API_URL, auth), auth);
accountResources.register({
  async clearPrivate(accountId) {
    disposeNotificationModels(accountId);
    schoolVerification.reset();
    moderation.reset();
    profile.reset();
    profileEdit.reset();
    avatar.reset();
    listingMedia.reset();
    listingCreate.reset();
    editMedia.reset();
    myListings.reset();
    listingEdit.reset();
    listingActions.reset();
    manageModels.forEach(m => m.dispose());
    manageModels.clear();
    editModels.forEach(v => { v.draft.dispose(); v.model.dispose(); v.media.dispose(); });
    editModels.clear();
  },
});

async function cancelLogin() {
  const pendingLogin = auth.getSnapshot().status === "guest" && auth.getSnapshot().busy;
  navigation.cancelLogin();
  if (pendingLogin) await auth.endSession();
}

async function login(input: LoginInput) {
  const hadIntent = navigation.getSnapshot().intent !== null;
  const loginEpoch = auth.getSnapshot().epoch + 1;
  await auth.login(input);
  if (!hadIntent && auth.getSnapshot().status === "authenticated" && auth.getSnapshot().epoch === loginEpoch) {
    await navigation.request({ action: "openPrivateProfile" });
  }
}

type UiOverlay =
  | null
  | { name: "report"; target: ReportTarget }
  | { name: "user-profile"; user: PublicUserTarget }
  | { name: "blocked-users" }
  | { name: "notification-settings" }
  | { name: "forgot-password"; initialEmail?: string }
  | { name: "change-password" };

function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("") || "SM";
}

export default function App() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const nav = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot);
  const moderationState = useSyncExternalStore(moderation.subscribe, moderation.getSnapshot);
  const [overlay, setOverlay] = useState<UiOverlay>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const registeredPushTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (state.status !== "authenticated" || !state.account) {
      setUnreadChatCount(0);
      return;
    }
    let cancelled = false;
    const syncChatUnread = () => {
      void chat
        .inbox()
        .then(page => {
          if (!cancelled) {
            setUnreadChatCount(page.items.reduce((sum, item) => sum + item.unread, 0));
          }
        })
        .catch(() => {
          /* Keep previous count on transient network error */
        });
    };
    syncChatUnread();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") syncChatUnread();
    }, 8000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [state.status, state.account?.id, state.epoch, nav.route.name]);

  useEffect(() => {
    if (state.status !== "authenticated" || !state.account) {
      setUnreadNotifications(0);
      return;
    }
    const model = notificationsFor(state.account.id, state.epoch);
    const sync = () => setUnreadNotifications(model.getSnapshot().unreadTotal);
    const unsub = model.subscribe(sync);
    void model.loadUnreadCount();
    sync();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void model.loadUnreadCount();
    }, 8000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [state.status, state.account?.id, state.epoch, nav.route.name]);

  useEffect(() => {
    if (state.status !== "authenticated" || !state.account) return;
    let cancelled = false;
    void registerForPushNotifications().then(device => {
      if (cancelled || !device) return;
      registeredPushTokenRef.current = device.token;
      void notificationsRepository.registerPushToken?.(device.token, device.platform).catch(() => undefined);
    });
    return () => { cancelled = true; };
  }, [state.status, state.account?.id, state.epoch]);

  useEffect(() => {
    return subscribePushResponses(data => {
      if (data.conversationId) {
        navigation.conversation(data.conversationId);
      } else if (data.listingId) {
        navigation.openListing(data.listingId);
      } else if (data.category === "ACCOUNT") {
        void navigation.request({ action: "openPrivateProfile" });
      } else {
        void navigation.request({ action: "openNotifications" });
      }
    });
  }, []);

  useEffect(() => {
    if (state.status === "authenticated" && moderation.getSnapshot().blocksStatus === "idle") {
      void moderation.loadBlocks();
    }
  }, [state.status, state.account?.id, state.epoch]);

  useEffect(() => {
    void auth.restore();
    analytics.track("APP_OPEN", "root");
    const globalErrors = (globalThis as { ErrorUtils?: { getGlobalHandler?: () => ((err: unknown, isFatal?: boolean) => void) | undefined; setGlobalHandler?: (fn: (err: unknown, isFatal?: boolean) => void) => void } }).ErrorUtils;
    if (globalErrors?.setGlobalHandler) {
      const previous = globalErrors.getGlobalHandler?.();
      globalErrors.setGlobalHandler((err, isFatal) => {
        analytics.trackError(isFatal ? "APP_CRASH" : "JS_ERROR", navigation.getSnapshot().route.name, err);
        previous?.(err, isFatal);
      });
    }
  }, []);

  useEffect(() => {
    const activeScreen = overlay?.name ?? nav.route.name;
    analytics.trackScreen(activeScreen);
    if (activeScreen === "listing") analytics.track("LISTING_VIEWED", "listing");
    if (activeScreen === "compose") analytics.track("COMPOSE_OPENED", "compose");
    if (activeScreen === "inbox" || activeScreen === "conversation") {
      analytics.track("CHAT_OPENED", activeScreen);
    }
  }, [nav.route.name, overlay?.name]);

  useEffect(() => {
    const currentKey = state.status === "authenticated" && state.account ? `${state.account.id}:${state.epoch}` : null;
    for (const [key, model] of notificationModels) if (key !== currentKey) { model.dispose(); notificationModels.delete(key); }
  }, [state.status, state.account?.id, state.epoch]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", next => {
      if (next !== "active") {
        void analytics.flush();
      }
      // Guest forms have no credential to revalidate; keep autofill/background transitions from discarding them.
      if (next === "active" && ["inbox", "conversation", "profile-edit", "listing-media", "compose", "listing-edit"].includes(navigation.getSnapshot().route.name) && auth.getSnapshot().status === "authenticated") {
        // Revalidate without replacing the epoch/draft when the system image picker returns.
        void auth.runPrivate(async () => undefined).catch(() => undefined);
      } else if (next === "active" && auth.getSnapshot().status !== "guest") void auth.restore({ force: true });
    });
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (overlay) {
        setOverlay(null);
        return true;
      }
      const route = navigation.getSnapshot().route.name;
      if (["login", "register"].includes(route)) { void cancelLogin(); return true; }
      if (route === "profile-edit" || route === "compose" || route === "listing-edit") return true;
      if (route === "conversation") { navigation.inbox(); return true; }
      if (route === "notifications") { navigation.closeNotifications(); return true; }
      if (["profile-verification"].includes(route)) { void navigation.request({ action: "openPrivateProfile" }); return true; }
      if (route === "search-filter") { navigation.closeFilters(); return true; }
      if (route === "listing") { navigation.backFromListing(); return true; }
      if (route !== "browse") { navigation.browse(); return true; }
      return false;
    });
    return () => { subscription.remove(); back.remove(); };
  }, [overlay]);

  const goHome = () => { setOverlay(null); navigation.browse(); };
  const goCategories = () => { setOverlay(null); void navigation.request({ action: "openMyListings" }); };
  const goCreate = () => { setOverlay(null); void navigation.request({ action: "createListing" }); };
  const goChat = () => { setOverlay(null); void navigation.request({ action: "openInbox" }); };
  const goProfile = () => { setOverlay(null); void navigation.request({ action: "openPrivateProfile" }); };

  function openListingContact(id: string) {
    setOverlay(null);
    void navigation.request({ action: "contactListing", listingId: id });
  }

  const route = nav.route;
  let screen;

  if (overlay?.name === "report") {
    screen = (
      <ReportScreen
        model={moderation}
        initialTarget={overlay.target}
        onBack={() => setOverlay(null)}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (overlay?.name === "user-profile") {
    screen = (
      <UserProfileScreen
        user={overlay.user}
        moderation={moderation}
        loadPublicProfile={publicUserRepository.get}
        onOpenListing={listingId => {
          setOverlay(null);
          navigation.openListing(listingId);
        }}
        onBack={() => setOverlay(null)}
        onChatWithUser={goChat}
        onReportUser={() => {
          if (state.status !== "authenticated") {
            setOverlay(null);
            navigation.login();
            return;
          }
          setOverlay({
            name: "report",
            target: {
              targetType: "ACCOUNT",
              targetId: overlay.user.id,
              accountId: overlay.user.id,
              accountName: overlay.user.name,
              title: overlay.user.name,
              meta: `Tài khoản · ${overlay.user.school}`,
            },
          });
        }}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (overlay?.name === "blocked-users") {
    screen = (
      <BlockedUsersScreen
        model={moderation}
        onBack={() => setOverlay(null)}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (overlay?.name === "notification-settings") {
    screen = (
      <NotificationSettingsScreen
        loadPreferences={loadNotificationPreferences}
        savePreferences={saveNotificationPreferences}
        onBack={() => setOverlay(null)}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (overlay?.name === "forgot-password") {
    screen = (
      <ForgotPasswordScreen
        initialEmail={overlay.initialEmail}
        api={passwordApi}
        onBack={() => setOverlay(null)}
        onCompleted={resetEmail => {
          setOverlay(null);
          navigation.login(resetEmail, false);
        }}
      />
    );
  } else if (overlay?.name === "change-password") {
    screen = (
      <ChangePasswordScreen
        api={passwordApi}
        onBack={() => setOverlay(null)}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (state.status === "checking" || (route.name === "recovery" && state.status !== "guest" && state.status !== "authenticated")) {
    screen = <AuthRecoveryScreen state={state} auth={auth} onBrowse={goHome} />;
  } else if (nav.resuming) {
    screen = (
      <AuthLayout title="Đang xác nhận quyền truy cập" subtitle="Kiểm tra lại phiên và ngữ cảnh trước khi tiếp tục." onBack={navigation.cancelLogin}>
        <ActivityIndicator />
      </AuthLayout>
    );
  } else if (route.name === "inbox" && state.status === "authenticated" && state.account) {
    screen = (
      <InboxScreen
        key={`${state.account.id}:${state.epoch}`}
        repository={chat}
        onOpen={navigation.conversation}
        onBack={navigation.browse}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "conversation" && state.status === "authenticated" && state.account) {
    screen = (
      <ConversationScreen
        key={`${state.account.id}:${state.epoch}:${route.conversationId}`}
        id={route.conversationId}
        accountId={state.account.id}
        repository={chat}
        onBack={navigation.inbox}
        blockedPeerIds={moderationState.blocks.map(b => b.account.id)}
        onOpenPeer={peer => {
          if (peer.id === state.account?.id) {
            goProfile();
            return;
          }
          setOverlay({
            name: "user-profile",
            user: {
              id: peer.id,
              name: peer.displayName,
              initials: initialsOf(peer.displayName),
              school: peer.schoolName ?? "Chưa xác thực trường",
              area: "TP.HCM",
              verified: peer.schoolVerified,
            },
          });
        }}
      />
    );
  } else if (route.name === "profile" && state.status === "authenticated" && state.account) {
    screen = (
      <AccountScreen
        key={state.account.id}
        model={profile}
        onBrowse={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        onMyListings={() => { void navigation.request({ action: "openMyListings" }); }}
        onEdit={() => navigation.profileDestination("edit")}
        onVerify={() => navigation.profileDestination("verification")}
        onChangePassword={() => setOverlay({ name: "change-password" })}
        onNotificationSettings={() => setOverlay({ name: "notification-settings" })}
        onBlockedUsers={() => setOverlay({ name: "blocked-users" })}
        unreadChatCount={unreadChatCount}
        blockedCount={moderationState.blocks.length}
        onEndSession={async () => {
          const pushToken = registeredPushTokenRef.current;
          registeredPushTokenRef.current = null;
          if (pushToken) {
            await notificationsRepository.unregisterPushToken?.(pushToken).catch(() => undefined);
          }
          setOverlay(null);
          navigation.resetForLogout();
          await auth.endSession();
        }}
      />
    );
  } else if (route.name === "notifications" && state.status === "authenticated" && state.account) {
    screen = (
      <NotificationsScreen
        key={`${state.account.id}:${state.epoch}`}
        model={notificationsFor(state.account.id, state.epoch)}
        onBack={navigation.closeNotifications}
        onOpenConversation={navigation.conversation}
        onOpenListing={navigation.openListing}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "listing-media" && state.status === "authenticated") {
    screen = (
      <AuthLayout title="Chuẩn bị ảnh tin đăng" subtitle="Ảnh tải lên được giữ tối đa 24 giờ khi chưa gắn tin." onBack={goProfile}>
        <ListingMediaPicker model={listingMedia} />
      </AuthLayout>
    );
  } else if (route.name === "profile-edit" && state.status === "authenticated") {
    screen = (
      <ProfileEditScreen
        key={state.account?.id}
        model={profileEdit}
        avatar={avatar}
        onBack={goProfile}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "profile-verification" && state.status === "authenticated" && state.account) {
    screen = (
      <SchoolVerificationScreen
        key={`${state.account.id}:${state.epoch}`}
        model={schoolVerification}
        onBack={goProfile}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "compose" && state.status === "authenticated") {
    screen = (
      <ListingComposeScreen
        model={listingCreate}
        media={listingMedia}
        draftBinding={createDraft}
        onBack={goHome}
        onCreated={id => {
          analytics.track("LISTING_CREATED", "compose");
          void home.loadCategories();
          void home.refresh();
          navigation.ownListing(id);
        }}
      />
    );
  } else if (route.name === "own-listing" && state.status === "authenticated") {
    screen = (
      <ManageListingScreen
        key={route.listingId}
        id={route.listingId}
        model={manageFor(route.listingId)}
        onEdit={navigation.editListing}
        onBack={() => { void navigation.request({ action: "openMyListings" }); }}
      />
    );
  } else if (route.name === "my-listings" && state.status === "authenticated") {
    screen = (
      <MyListingsScreen
        model={myListings}
        onOpen={navigation.ownListing}
        onEdit={navigation.editListing}
        onCloseListing={async id => {
          const m = manageFor(id);
          await m.load(id);
          await m.act("CLOSE");
          await myListings.load();
        }}
        onRemoveListing={async id => {
          const m = manageFor(id);
          await m.load(id);
          await m.act("REMOVE");
          await myListings.load();
        }}
        onCreate={goCreate}
        onBack={goHome}
        onCategories={goCategories}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "listing-edit" && state.status === "authenticated") {
    screen = (
      <ListingEditScreen
        id={route.listingId}
        model={editFor(route.listingId).model}
        media={editFor(route.listingId).media}
        draftBinding={editFor(route.listingId).draft}
        onBack={() => navigation.ownListing(route.listingId)}
        onSaved={id => {
          myListings.reset();
          navigation.ownListing(id);
        }}
      />
    );
  } else if (route.name === "register") {
    screen = (
      <RegisterScreen
        register={register}
        otpApi={registrationOtp}
        onRegistered={email => navigation.login(email, true)}
        onLogin={() => navigation.login()}
        onBack={() => { void cancelLogin(); }}
      />
    );
  } else if (route.name === "login") {
    screen = (
      <LoginScreen
        key={`${route.email}:${route.created}`}
        email={route.email}
        created={route.created}
        login={login}
        notice={nav.message || state.message}
        onRegister={navigation.register}
        onForgotPassword={() => setOverlay({ name: "forgot-password", initialEmail: route.email })}
        onCancel={() => { void cancelLogin(); }}
      />
    );
  } else if (route.name === "home-search") {
    screen = (
      <SearchScreen
        model={search}
        onBack={goHome}
        onFilter={navigation.openFilters}
        onListing={navigation.openListing}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else if (route.name === "search-filter") {
    screen = (
      <FilterScreen
        model={search}
        onBack={navigation.closeFilters}
        onApply={filters => {
          search.applyFilters(filters);
          navigation.closeFilters();
        }}
      />
    );
  } else if (route.name === "listing") {
    screen = (
      <ListingDetailScreen
        id={route.listingId}
        model={detail}
        viewerId={state.status === "authenticated" ? state.account?.id ?? null : null}
        onBack={navigation.backFromListing}
        onManage={navigation.ownListing}
        onContact={openListingContact}
        onReport={listing => {
          if (state.status !== "authenticated") {
            navigation.login();
            return;
          }
          setOverlay({
            name: "report",
            target: {
              targetType: "LISTING",
              targetId: listing.id,
              listingId: listing.id,
              listingTitle: listing.title,
              accountId: listing.owner.id,
              accountName: listing.owner.displayName,
              title: listing.title,
              meta: `Tin #${listing.id.slice(0, 6).toUpperCase()} · Người đăng: ${listing.owner.displayName}`,
            },
          });
        }}
        onOpenSeller={listing => {
          if (state.status === "authenticated" && state.account?.id === listing.owner.id) {
            goProfile();
            return;
          }
          setOverlay({
            name: "user-profile",
            user: {
              id: listing.owner.id,
              name: listing.owner.displayName,
              initials: initialsOf(listing.owner.displayName),
              school: "Thành viên StudentMart",
              area: listing.area.name,
              verified: false,
            },
          });
        }}
        message={nav.message}
      />
    );
  } else if (route.name === "browse" && route.categories) {
    screen = (
      <CategoriesScreen
        searchModel={search}
        onBrowseFiltered={filters => {
          navigation.openHomeSearch({
            query: "",
            type: filters.type,
            ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
          });
          search.applyFilters(filters);
        }}
        onOpenAdvancedFilter={() => {
          navigation.openHomeSearch({ query: "", type: "ALL" });
          navigation.openFilters();
        }}
        onHome={goHome}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        unreadChatCount={unreadChatCount}
      />
    );
  } else {
    screen = (
      <HomeScreen
        model={home}
        onSearch={openSearch}
        onFilter={() => {
          openSearch({ query: home.getSnapshot().query.trim(), type: "ALL" });
          navigation.openFilters();
        }}
        onListing={navigation.openListing}
        onCategories={goCategories}
        onCreate={goCreate}
        onChat={goChat}
        onProfile={goProfile}
        onNotifications={() => { void navigation.request({ action: "openNotifications" }); }}
        unreadNotifications={unreadNotifications}
        unreadChatCount={unreadChatCount}
        message={nav.message || state.message}
      />
    );
  }
  return (
    <AppErrorBoundary
      onError={error => {
        analytics.trackError("APP_CRASH", overlay?.name ?? nav.route.name, error);
      }}
    >
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <InboxNavigationContext.Provider value={goChat}>
          {screen}
        </InboxNavigationContext.Provider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
