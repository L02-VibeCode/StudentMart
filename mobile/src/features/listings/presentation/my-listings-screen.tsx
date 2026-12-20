import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import type { createMyListingsModel } from "../business/my-listings-model";
import { listingStatus } from "../business/listing-manage";
import { BottomNavigation } from "./bottom-navigation";

const STATUS_TABS = [
  ["OPEN", "Đang hiển thị"],
  ["CLOSED", "Đã đóng"],
  ["COMPLETED", "Đã hoàn tất"],
  ["REMOVED", "Đã gỡ"],
] as const;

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
    const title = kind === "CLOSE" ? "Đóng tin đăng?" : "Xóa / Gỡ tin đăng?";
    const body =
      kind === "CLOSE"
        ? "Đóng tin không đồng nghĩa đã hoàn tất. Bạn có thể tự xác nhận hoàn tất trong phần Quản lý tin."
        : "Tin đã gỡ sẽ ẩn khỏi danh sách công khai và không thể mở lại.";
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
        <Text accessibilityRole="header" style={styles.pageTitle}>
          Tin đăng của tôi
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onCreate}
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
        >
          <Text style={styles.addBtnText}>+ Đăng tin</Text>
        </Pressable>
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
          <View style={styles.headerBlock}>
            <View style={styles.tabs}>
              {STATUS_TABS.map(([s, label]) => {
                const active = s === state.status;
                return (
                  <Pressable
                    key={s}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => model.filter(s)}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {!!state.message && (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {state.message}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          state.busy ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.muted}>Đang tải tin đăng của bạn…</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {state.loaded ? "Chưa có tin ở trạng thái này" : "Chưa tải được danh sách tin"}
              </Text>
              <Text style={styles.muted}>
                {state.loaded
                  ? "Bấm “+ Đăng tin” để đăng bán, tìm mua hoặc trao đổi món đồ của bạn."
                  : "Kiểm tra kết nối rồi thử tải lại."}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void model.load();
                }}
                style={styles.retryBtn}
              >
                <Text style={styles.retryText}>Tải lại</Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item }) => {
          const isOpen = item.lifecycle.status === "OPEN";
          const priceLabel =
            item.type === "SELL"
              ? `${item.price?.toLocaleString("vi-VN")}đ`
              : item.type === "BUY"
                ? item.budget === null
                  ? "Chưa khai báo ngân sách"
                  : `≤ ${item.budget?.toLocaleString("vi-VN")}đ`
                : "Trao đổi";

          return (
            <View style={styles.card}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpen(item.id)}
                style={styles.cardTop}
              >
                {item.images[0] ? (
                  <Image
                    source={{ uri: item.images[0].url }}
                    accessibilityLabel={`Ảnh ${item.title}`}
                    style={styles.thumb}
                  />
                ) : (
                  <View style={[styles.thumb, styles.thumbFallback]}>
                    <Text style={styles.thumbFallbackText}>No img</Text>
                  </View>
                )}
                <View style={styles.cardInfo}>
                  <Text numberOfLines={2} style={styles.cardTitle}>
                    {item.title}
                  </Text>
                  <Text style={styles.price}>{priceLabel}</Text>
                  <View style={[styles.statusBadge, isOpen && styles.statusBadgeOpen]}>
                    <Text style={[styles.statusText, isOpen && styles.statusTextOpen]}>
                      {isOpen ? "• Đang hiển thị" : listingStatus(item)}
                    </Text>
                  </View>
                  <Text style={styles.area}>{item.area.name}</Text>
                </View>
              </Pressable>

              <View style={styles.actionsRow}>
                {isOpen && (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === item.id}
                      onPress={() => (onEdit ? onEdit(item.id) : onOpen(item.id))}
                      style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionText}>Chỉnh sửa</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === item.id}
                      onPress={() => confirmCardAction(item.id, "CLOSE")}
                      style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionText}>
                        {busyId === item.id ? "Đang xử lý…" : "Đóng tin"}
                      </Text>
                    </Pressable>
                  </>
                )}
                {item.lifecycle.status !== "REMOVED" && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === item.id}
                    onPress={() => confirmCardAction(item.id, "REMOVE")}
                    style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.actionDanger}>Xóa tin</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          <View style={styles.footerBlock}>
            {state.nextCursor && (
              <Pressable
                accessibilityRole="button"
                disabled={state.busy}
                onPress={() => {
                  void model.load(true);
                }}
                style={styles.loadMoreBtn}
              >
                <Text style={styles.retryText}>Tải thêm tin</Text>
              </Pressable>
            )}
            <Text style={styles.note}>
              Đóng tin không đồng nghĩa đã hoàn tất. Bạn tự xác nhận hoàn tất trong phần Chỉnh sửa
              hoặc Quản lý tin.
            </Text>
          </View>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  pageTitle: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  addBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  addBtnText: { color: colors.textOnPrimary, fontSize: 13.5, fontWeight: "700" },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 12,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 24,
  },
  headerBlock: { gap: 10, marginBottom: 2 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tab: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  tabActive: { backgroundColor: colors.primarySoft },
  tabText: { fontSize: 13.5, color: colors.textSecondary, fontWeight: "500" },
  tabTextActive: { color: colors.primary, fontWeight: "700" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12,
  },
  cardTop: { flexDirection: "row", gap: 12 },
  thumb: { width: 78, height: 78, borderRadius: radius.md, backgroundColor: "#EFEFEF" },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  thumbFallbackText: { color: colors.textMuted, fontSize: 11 },
  cardInfo: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: colors.textPrimary, lineHeight: 20 },
  price: { fontSize: 16, fontWeight: "700", color: colors.primary },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  statusBadgeOpen: { backgroundColor: colors.successBg },
  statusText: { fontSize: 11.5, fontWeight: "600", color: colors.textSecondary },
  statusTextOpen: { color: colors.success },
  area: { fontSize: 12, color: colors.textSecondary },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontSize: 13, fontWeight: "600", color: colors.textPrimary },
  actionDanger: { fontSize: 13, fontWeight: "600", color: colors.danger },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 8,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 },
  retryBtn: { paddingVertical: 8, paddingHorizontal: 14 },
  retryText: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 13 },
  footerBlock: { gap: 10, paddingTop: 4 },
  loadMoreBtn: {
    alignSelf: "center",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  note: { fontSize: 12, lineHeight: 18, color: colors.textMuted, textAlign: "center" },
});
