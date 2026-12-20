import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon, type HomeIconName } from "../../listings/presentation/home-icon";
import {
  formatNotificationTime,
  type AppNotification,
  type NotificationCategory,
  type NotificationsModel,
} from "../business/notifications";

type FilterTab = "ALL" | NotificationCategory;

const TABS: [FilterTab, string][] = [
  ["ALL", "Tất cả"],
  ["MESSAGE", "Tin nhắn"],
  ["LISTING", "Tin đăng"],
  ["ACCOUNT", "Tài khoản"],
];

const iconFor = (category: NotificationCategory): HomeIconName =>
  category === "MESSAGE" ? "chat" : category === "LISTING" ? "list" : "mail";

export function NotificationsScreen({
  model,
  onBack,
  onOpenConversation,
  onOpenListing,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  model: NotificationsModel;
  onBack(): void;
  onOpenConversation(conversationId: string): void;
  onOpenListing?: (listingId: string) => void;
  onHome?: () => void;
  onCategories?: () => void;
  onCreate?: () => void;
  onChat?: () => void;
  onProfile?: () => void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [tab, setTab] = useState<FilterTab>("ALL");

  useEffect(() => {
    if (model.getSnapshot().status === "idle") {
      void model.load();
    } else {
      void model.refresh();
    }
    void model.loadUnreadCount();
  }, [model]);

  const visibleItems =
    tab === "ALL" ? state.items : state.items.filter(item => item.category === tab);
  const unreadCount =
    tab === "ALL"
      ? Math.max(state.unreadTotal, visibleItems.filter(item => !item.read).length)
      : Math.max(state.unreadByCategory[tab], visibleItems.filter(item => !item.read).length);

  async function open(item: AppNotification) {
    try {
      const confirmed = item.read ? item : await model.markRead(item.id);
      if (confirmed.category === "MESSAGE") {
        if (!confirmed.conversationId) {
          Alert.alert(
            "Không mở được nội dung",
            "Thông báo không có liên kết hội thoại hợp lệ. Danh sách vẫn hiển thị theo trạng thái đã lưu.",
          );
          return;
        }
        onOpenConversation(confirmed.conversationId);
        return;
      }
      if (confirmed.category === "LISTING" && confirmed.listingId && onOpenListing) {
        onOpenListing(confirmed.listingId);
        return;
      }
      if (confirmed.category === "ACCOUNT" && onProfile) {
        onProfile();
      }
    } catch {
      /* The row shows the server-safe error and retry action. */
    }
  }

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Thông báo
        </Text>
      </View>

      <View style={styles.tabsWrap}>
        {TABS.map(([key, label]) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(key)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {state.loadError && state.items.length > 0 && (
        <View style={styles.refreshError}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {state.loadError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void model.refresh();
            }}
            style={styles.retryButton}
          >
            <Text style={styles.link}>Thử lại</Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={visibleItems}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, visibleItems.length === 0 && styles.emptyList]}
        refreshing={state.refreshing}
        onRefresh={() => {
          void model.refresh();
        }}
        onEndReached={() => {
          void model.loadMore();
        }}
        onEndReachedThreshold={0.35}
        ListHeaderComponent={
          visibleItems.length > 0 ? (
            <View>
              <View style={styles.subBar}>
                <Text style={styles.unreadCount}>{unreadCount} chưa đọc</Text>
                {unreadCount > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={state.markingAll}
                    onPress={() => {
                      void model.markAllRead(tab === "ALL" ? undefined : tab);
                    }}
                  >
                    <Text style={[styles.markAllText, state.markingAll && styles.pressed]}>
                      {state.markingAll ? "Đang cập nhật…" : "Đánh dấu tất cả đã đọc"}
                    </Text>
                  </Pressable>
                )}
              </View>
              {!!state.markAllError && (
                <View style={styles.refreshError}>
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {state.markAllError}
                  </Text>
                </View>
              )}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          state.status === "loading" ? (
            <View style={styles.emptyWrap}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.emptySub}>Đang tải thông báo…</Text>
            </View>
          ) : state.status === "error" ? (
            <View style={styles.emptyWrap}>
              <Text accessibilityRole="alert" style={styles.emptyTitle}>
                Chưa tải được thông báo
              </Text>
              <Text style={styles.emptySub}>
                {state.loadError ?? "Kiểm tra kết nối rồi thử lại."}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void model.load();
                }}
                style={({ pressed }) => [styles.exploreBtn, pressed && styles.pressed]}
              >
                <Text style={styles.exploreBtnText}>Thử tải lại</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <View style={styles.emptyCircle}>
                <HomeIcon name="bell" color={colors.primary} size={32} />
              </View>
              <Text accessibilityRole="header" style={styles.emptyTitle}>
                Chưa có thông báo
              </Text>
              <Text style={styles.emptySub}>
                Tin nhắn mới, cập nhật tin đăng và hoạt động tài khoản sẽ xuất hiện tại đây.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onHome ?? onBack}
                style={({ pressed }) => [styles.exploreBtn, pressed && styles.pressed]}
              >
                <Text style={styles.exploreBtnText}>Khám phá ngay</Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item }) => (
          <NotificationRow
            item={item}
            busy={!!state.pending[item.id]}
            error={state.actionErrors[item.id] || null}
            onOpen={() => {
              void open(item);
            }}
            onRetry={() => {
              void open(item);
            }}
          />
        )}
        ListFooterComponent={
          state.loadingMore ? (
            <View style={styles.footer}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.emptySub}>Đang tải thêm…</Text>
            </View>
          ) : state.pageError ? (
            <View style={styles.footerError}>
              <Text accessibilityRole="alert" style={styles.errorText}>
                {state.pageError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void model.loadMore();
                }}
                style={styles.retryButton}
              >
                <Text style={styles.link}>Tải lại trang</Text>
              </Pressable>
            </View>
          ) : visibleItems.length > 0 && !state.nextCursor ? (
            <Text style={styles.endNote}>Bạn đã xem hết thông báo trong nhóm này.</Text>
          ) : undefined
        }
      />

      {onHome && onCategories && onCreate && onProfile && (
        <BottomNavigation
          active="home"
          onHome={onHome}
          onCategories={onCategories}
          onCreate={onCreate}
          onChat={onChat}
          onProfile={onProfile}
          unreadChatCount={unreadChatCount}
        />
      )}
    </SafeAreaView>
  );
}

function NotificationRow({
  item,
  busy,
  error,
  onOpen,
  onRetry,
}: {
  item: AppNotification;
  busy: boolean;
  error: string | null;
  onOpen(): void;
  onRetry(): void;
}) {
  const title =
    item.title ??
    (item.type === "NEW_MESSAGE"
      ? `${item.actorName ?? "Có người dùng"} đã gửi tin nhắn mới`
      : item.type === "LISTING_CREATED"
        ? "Tin đăng đã được hiển thị"
        : item.type === "LISTING_UPDATED"
          ? "Tin đăng đã được cập nhật"
          : item.type === "LISTING_CLOSED"
            ? "Tin đăng đã được đóng"
            : item.type === "LISTING_COMPLETED"
              ? "Tin đăng đã hoàn tất"
              : item.type === "LISTING_REMOVED"
                ? "Tin đăng đã được gỡ"
                : item.type === "PROFILE_UPDATED"
                  ? "Hồ sơ đã được cập nhật"
                  : item.type === "AVATAR_UPDATED"
                    ? "Ảnh đại diện đã được cập nhật"
                    : item.type === "SCHOOL_VERIFIED"
                      ? "Xác thực email trường thành công"
                      : "Bạn có thông báo mới");
  const body =
    item.body ??
    (item.listingTitle
      ? `Tin đăng: ${item.listingTitle}`
      : item.category === "ACCOUNT"
        ? "Thông tin tài khoản của bạn vừa được cập nhật."
        : "Nội dung liên quan không còn sẵn có");
  const spoken = `${title}${item.listingTitle ? `, tin đăng ${item.listingTitle}` : ""}, ${formatNotificationTime(item.createdAt)}, ${item.read ? "đã đọc" : "chưa đọc"}`;

  return (
    <View style={[styles.row, !item.read && styles.rowUnread]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={
          item.read ? "Mở nội dung liên quan" : "Đánh dấu đã đọc rồi mở nội dung liên quan"
        }
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={onOpen}
        style={({ pressed }) => [styles.rowPress, pressed && styles.pressed]}
      >
        <View style={[styles.iconBox, !item.read ? styles.iconBoxUnread : styles.iconBoxRead]}>
          <HomeIcon
            name={iconFor(item.category)}
            color={!item.read ? colors.primary : colors.textSecondary}
            size={18}
          />
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, !item.read && styles.rowTitleUnread]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.rowText} numberOfLines={2}>
            {body}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.rowTime}>{formatNotificationTime(item.createdAt)}</Text>
            <Text style={!item.read ? styles.unreadLabel : styles.readLabel}>
              {!item.read ? "• Chưa đọc" : "Đã đọc"}
            </Text>
          </View>
        </View>
        {item.thumbnailUrl ? <ListingThumbnail uri={item.thumbnailUrl} /> : null}
        {busy && <ActivityIndicator accessibilityLabel="Đang cập nhật" color={colors.primary} />}
      </Pressable>
      {error ? (
        <View style={styles.actionError}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thử đánh dấu đã đọc lại"
            disabled={busy}
            onPress={onRetry}
            style={styles.retryButton}
          >
            <Text style={styles.link}>{busy ? "Đang thử…" : "Thử lại"}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function ListingThumbnail({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      accessibilityIgnoresInvertColors
      source={{ uri }}
      onError={() => setFailed(true)}
      style={styles.thumbnail}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  backBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  backArrow: { fontSize: 28, color: colors.textPrimary, lineHeight: 32, marginTop: -2 },
  headerTitle: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  tabsWrap: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  tabActive: { backgroundColor: colors.primarySoft },
  tabText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  tabTextActive: { color: colors.primary, fontWeight: "700" },
  list: { flexGrow: 1, paddingBottom: 24 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  subBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  unreadCount: { fontSize: 12.5, color: colors.textSecondary },
  markAllText: { fontSize: 12.5, fontWeight: "700", color: colors.primary },
  row: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  rowUnread: { backgroundColor: "#FFF6EC" },
  rowPress: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBoxUnread: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
  },
  iconBoxRead: { backgroundColor: colors.surfaceMuted },
  rowBody: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  rowTitleUnread: { fontWeight: "700" },
  rowText: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  rowTime: { fontSize: 11.5, color: colors.textMuted },
  unreadLabel: { fontSize: 11.5, fontWeight: "700", color: colors.primary },
  readLabel: { fontSize: 11.5, color: colors.textMuted },
  thumbnail: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: "#EFEFEF" },
  actionError: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
  },
  refreshError: {
    marginHorizontal: 14,
    marginTop: 10,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  errorText: { color: colors.danger, fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  retryButton: { minHeight: 34, paddingHorizontal: 8, justifyContent: "center" },
  link: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  footer: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  footerError: {
    margin: 14,
    padding: 12,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    alignItems: "center",
    gap: 4,
  },
  endNote: { fontSize: 12, color: colors.textMuted, textAlign: "center", paddingVertical: 20 },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
    backgroundColor: colors.surface,
  },
  emptyCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  emptySub: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, textAlign: "center" },
  exploreBtn: {
    marginTop: 8,
    width: "100%",
    maxWidth: 320,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  exploreBtnText: { color: colors.textOnPrimary, fontSize: 15, fontWeight: "700" },
});
