import { useState, useSyncExternalStore } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon, type HomeIconName } from "../../listings/presentation/home-icon";
import type {
  MockNotification,
  MockNotificationsStore,
  NotificationCategory,
} from "../data/mock-notifications-store";

type FilterTab = "all" | NotificationCategory;

const TABS: [FilterTab, string][] = [
  ["all", "Tất cả"],
  ["chat", "Tin nhắn"],
  ["listing", "Tin đăng"],
  ["account", "Tài khoản"],
];

const iconFor = (category: NotificationCategory): HomeIconName =>
  category === "chat" ? "chat" : category === "listing" ? "list" : "mail";

export function NotificationsScreen({
  store,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  store: MockNotificationsStore;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const all = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [tab, setTab] = useState<FilterTab>("all");

  const visible = tab === "all" ? all : all.filter(n => n.category === tab);
  const unreadItems = visible.filter(n => !n.read);
  const readItems = visible.filter(n => n.read);

  function renderRow(item: MockNotification) {
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        onPress={() => {
          store.markRead(item.id);
          if (item.category === "chat") onChat();
        }}
        style={({ pressed }) => [
          styles.row,
          !item.read && styles.rowUnread,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.iconBox, !item.read ? styles.iconBoxUnread : styles.iconBoxRead]}>
          <HomeIcon
            name={iconFor(item.category)}
            color={!item.read ? colors.primary : colors.textSecondary}
            size={18}
          />
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, !item.read && styles.rowTitleUnread]}>{item.title}</Text>
          <Text numberOfLines={2} style={styles.rowText}>
            {item.body}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.rowTime}>{item.time}</Text>
            <Text style={!item.read ? styles.unreadLabel : styles.readLabel}>
              {!item.read ? "• Chưa đọc" : "Đã đọc"}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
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

      {visible.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyCircle}>
            <HomeIcon name="bell" color={colors.primary} size={32} />
          </View>
          <Text style={styles.emptyTitle}>Chưa có thông báo</Text>
          <Text style={styles.emptySub}>
            Tin nhắn mới, cập nhật tin đăng và hoạt động tài khoản sẽ xuất hiện tại đây.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onHome}
            style={({ pressed }) => [styles.exploreBtn, pressed && styles.pressed]}
          >
            <Text style={styles.exploreBtnText}>Khám phá ngay</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.subBar}>
            <Text style={styles.unreadCount}>{unreadItems.length} chưa đọc</Text>
            {unreadItems.length > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => store.markAllRead(tab === "all" ? undefined : tab)}
              >
                <Text style={styles.markAllText}>Đánh dấu tất cả đã đọc</Text>
              </Pressable>
            )}
          </View>

          {unreadItems.length > 0 && (
            <View style={styles.group}>
              <Text style={styles.groupTitle}>Mới nhất</Text>
              <View style={styles.groupList}>{unreadItems.map(renderRow)}</View>
            </View>
          )}

          {readItems.length > 0 && (
            <View style={styles.group}>
              <Text style={styles.groupTitle}>Trước đó</Text>
              <View style={styles.groupList}>{readItems.map(renderRow)}</View>
            </View>
          )}

          <Text style={styles.endNote}>Bạn đã xem hết thông báo trong nhóm này.</Text>
        </ScrollView>
      )}

      <BottomNavigation
        active="home"
        onHome={onHome}
        onCategories={onCategories}
        onCreate={onCreate}
        onChat={onChat}
        onProfile={onProfile}
        unreadChatCount={unreadChatCount}
      />
    </SafeAreaView>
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
  scrollContent: { paddingBottom: 24 },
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
  group: { marginTop: 8 },
  groupTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textSecondary,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  groupList: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.divider,
  },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  rowUnread: { backgroundColor: "#FFF6EC" },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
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
  endNote: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 20,
  },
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
  emptyTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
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
