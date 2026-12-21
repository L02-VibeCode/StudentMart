import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { createMyListingsModel } from "../business/my-listings-model";
import { listingStatus } from "../business/listing-manage";
import { BottomNavigation } from "./bottom-navigation";
import { HomeIcon } from "./home-icon";

const STATUS_TABS = [
  ["OPEN", "Đang hiển thị"],
  ["CLOSED", "Đã đóng"],
  ["COMPLETED", "Hoàn tất"],
  ["REMOVED", "Đã gỡ"],
] as const;

function statusPalette(status: string) {
  if (status === "OPEN") {
    return { bg: colors.successBg, fg: colors.success, dot: colors.success };
  }
  if (status === "COMPLETED") {
    return { bg: "#EFF6FF", fg: "#1D4ED8", dot: "#2563EB" };
  }
  if (status === "REMOVED") {
    return { bg: colors.dangerBg, fg: colors.danger, dot: colors.danger };
  }
  return { bg: colors.surfaceMuted, fg: colors.textSecondary, dot: colors.textMuted };
}

function listingTypeLabel(type: "SELL" | "BUY" | "EXCHANGE") {
  if (type === "SELL") return "Tin bán";
  if (type === "BUY") return "Tìm mua";
  return "Trao đổi";
}

export function MyListingsScreen({
  model,
  onOpen,
  onEdit,
  onCloseListing,
  onRemoveListing,
  onCreate,
  onBack,
  onCategories,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  model: ReturnType<typeof createMyListingsModel>;
  onOpen(id: string): void;
  onEdit?: (id: string) => void;
  onCloseListing?: (id: string) => Promise<void>;
  onRemoveListing?: (id: string) => Promise<void>;
  onCreate(): void;
  onBack(): void;
  onCategories?: () => void;
  onChat?: () => void;
  onProfile?: () => void;
  unreadChatCount?: number;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void model.load();
  }, [model]);

  function confirmCardAction(id: string, kind: "CLOSE" | "REMOVE") {
    const title = kind === "CLOSE" ? "Tạm đóng tin đăng?" : "Xóa tin đăng?";
    const body =
      kind === "CLOSE"
        ? "Tin sẽ tạm ẩn khỏi danh sách công khai. Bạn có thể đánh dấu hoàn tất trong trang Quản lý tin."
        : "Tin đã xóa sẽ bị gỡ khỏi danh sách công khai và không thể mở lại.";
    Alert.alert(title, body, [
      { text: "Hủy", style: "cancel" },
      {
        text: kind === "CLOSE" ? "Đóng tin" : "Xóa tin",
        style: kind === "REMOVE" ? "destructive" : "default",
        onPress: () => {
          const run = kind === "CLOSE" ? onCloseListing : onRemoveListing;
          if (!run) {
            onOpen(id);
            return;
          }
          setBusyId(id);
          void run(id).finally(() => setBusyId(null));
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.topHeader}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={styles.pageTitle}>
            Quản lý tin đăng
          </Text>
          <Text style={styles.pageSubtitle}>
            {state.loaded ? `${state.items.length} tin trong mục này` : "Theo dõi & cập nhật tin của bạn"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onCreate}
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
        >
          <Text style={styles.addBtnText}>+ Đăng tin</Text>
        </Pressable>
      </View>

      <View style={styles.tabsBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContent}
        >
          {STATUS_TABS.map(([s, label]) => {
            const active = s === state.status;
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => model.filter(s)}
                style={({ pressed }) => [
                  styles.tab,
                  active && styles.tabActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                {active && state.loaded ? (
                  <View style={styles.tabCountBadge}>
                    <Text style={styles.tabCountText}>{state.items.length}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={state.items}
        keyExtractor={i => i.id}
        contentContainerStyle={styles.content}
        refreshing={state.busy && state.items.length > 0}
        onRefresh={() => {
          void model.load();
        }}
        ListHeaderComponent={
          state.message ? (
            <View style={styles.errorBanner}>
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {state.message}
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          state.busy ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.muted}>Đang tải danh sách tin…</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <HomeIcon name="list" color={colors.primary} size={26} />
              </View>
              <Text style={styles.emptyTitle}>
                {state.loaded ? "Chưa có tin nào ở mục này" : "Chưa tải được danh sách tin"}
              </Text>
              <Text style={styles.muted}>
                {state.loaded
                  ? state.status === "OPEN"
                    ? "Đăng món đồ cũ, giáo trình hoặc tìm mua ngay để kết nối với sinh viên quanh bạn."
                    : "Các tin chuyển sang trạng thái này sẽ xuất hiện tại đây."
                  : "Kiểm tra lại kết nối mạng rồi bấm tải lại."}
              </Text>
              {state.loaded && state.status === "OPEN" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onCreate}
                  style={({ pressed }) => [styles.emptyPrimaryBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.emptyPrimaryText}>+ Đăng tin mới</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void model.load();
                  }}
                  style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.retryText}>Tải lại</Text>
                </Pressable>
              )}
            </View>
          )
        }
        renderItem={({ item }) => {
          const isOpen = item.lifecycle.status === "OPEN";
          const palette = statusPalette(item.lifecycle.status);
          const isBusy = busyId === item.id;
          const priceLabel =
            item.type === "SELL"
              ? `${item.price?.toLocaleString("vi-VN")}đ`
              : item.type === "BUY"
                ? item.budget === null
                  ? "Thỏa thuận ngân sách"
                  : `≤ ${item.budget?.toLocaleString("vi-VN")}đ`
                : "Trao đổi";

          return (
            <View style={styles.card}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpen(item.id)}
                style={({ pressed }) => [styles.cardTop, pressed && styles.pressed]}
              >
                <View style={styles.thumbWrap}>
                  {item.images[0] ? (
                    <Image
                      source={{ uri: item.images[0].url }}
                      accessibilityLabel={`Ảnh ${item.title}`}
                      style={styles.thumb}
                    />
                  ) : (
                    <View style={[styles.thumb, styles.thumbFallback]}>
                      <HomeIcon name="list" color={colors.textMuted} size={22} />
                    </View>
                  )}
                  {item.images.length > 1 ? (
                    <View style={styles.imgCountBadge}>
                      <Text style={styles.imgCountText}>{item.images.length} ảnh</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.cardInfo}>
                  <View style={styles.badgesRow}>
                    <View style={styles.typePill}>
                      <Text style={styles.typePillText}>{listingTypeLabel(item.type)}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: palette.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: palette.dot }]} />
                      <Text style={[styles.statusText, { color: palette.fg }]}>
                        {isOpen ? "Đang hiển thị" : listingStatus(item)}
                      </Text>
                    </View>
                  </View>

                  <Text numberOfLines={2} style={styles.cardTitle}>
                    {item.title}
                  </Text>

                  <Text style={styles.price}>{priceLabel}</Text>

                  <View style={styles.metaRow}>
                    <HomeIcon name="pin" color={colors.textMuted} size={12} />
                    <Text numberOfLines={1} style={styles.area}>
                      {item.area.name}
                    </Text>
                  </View>
                </View>
              </Pressable>

              <View style={styles.actionsRow}>
                {isOpen ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => (onEdit ? onEdit(item.id) : onOpen(item.id))}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        styles.actionEditBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.actionEditText}>Chỉnh sửa</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => confirmCardAction(item.id, "CLOSE")}
                      style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionText}>{isBusy ? "Đang xử lý…" : "Đóng tin"}</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isBusy}
                    onPress={() => onOpen(item.id)}
                    style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.actionText}>Xem chi tiết</Text>
                  </Pressable>
                )}

                {item.lifecycle.status !== "REMOVED" ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isBusy}
                    onPress={() => confirmCardAction(item.id, "REMOVE")}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      styles.actionDangerBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.actionDanger}>Xóa</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          state.nextCursor ? (
            <View style={styles.footerBlock}>
              <Pressable
                accessibilityRole="button"
                disabled={state.busy}
                onPress={() => {
                  void model.load(true);
                }}
                style={({ pressed }) => [styles.loadMoreBtn, pressed && styles.pressed]}
              >
                <Text style={styles.retryText}>Tải thêm tin</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.footerSpacer} />
          )
        }
      />

      <BottomNavigation
        active="my-listings"
        onHome={onBack}
        onCategories={onCategories ?? onBack}
        onCreate={onCreate}
        onChat={onChat}
        onProfile={onProfile ?? onBack}
        unreadChatCount={unreadChatCount}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  headerCopy: { flex: 1, gap: 2 },
  pageTitle: { fontSize: 20, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.2 },
  pageSubtitle: { fontSize: 12.5, color: colors.textSecondary },
  addBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  addBtnText: { color: colors.textOnPrimary, fontSize: 13.5, fontWeight: "700" },
  tabsBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    paddingBottom: 10,
  },
  tabsContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: "center",
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primarySoftBorder,
  },
  tabText: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  tabTextActive: { color: colors.primary, fontWeight: "700" },
  tabCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tabCountText: { fontSize: 11, fontWeight: "700", color: colors.textOnPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 14,
    gap: 12,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 24,
  },
  errorBanner: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  error: { color: colors.danger, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  cardTop: { flexDirection: "row", gap: 12 },
  thumbWrap: { position: "relative" },
  thumb: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  imgCountBadge: {
    position: "absolute",
    bottom: 4,
    right: 4,
    backgroundColor: "rgba(0,0,0,0.62)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  imgCountText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  cardInfo: { flex: 1, gap: 4, justifyContent: "space-between" },
  badgesRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  typePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typePillText: { fontSize: 11, fontWeight: "600", color: colors.textSecondary },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: radius.pill,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: "700" },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary, lineHeight: 20 },
  price: { fontSize: 16, fontWeight: "800", color: colors.primary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  area: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  actionEditBtn: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primarySoftBorder,
  },
  actionEditText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  actionText: { fontSize: 13, fontWeight: "600", color: colors.textPrimary },
  actionDangerBtn: {
    flex: 0.72,
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  actionDanger: { fontSize: 13, fontWeight: "700", color: colors.danger },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 22,
    paddingVertical: 30,
    gap: 10,
    alignItems: "center",
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  muted: { fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 },
  emptyPrimaryBtn: {
    marginTop: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  emptyPrimaryText: { color: colors.textOnPrimary, fontSize: 13.5, fontWeight: "700" },
  retryBtn: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
    backgroundColor: colors.primarySoft,
  },
  retryText: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  footerBlock: { paddingTop: 6, alignItems: "center" },
  footerSpacer: { height: 8 },
  loadMoreBtn: {
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
