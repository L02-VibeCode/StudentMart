import { useEffect, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton } from "../../auth/presentation/auth-components";
import { HomeIcon } from "./home-icon";
import type { ListingActionsModel } from "../business/listing-edit-model";
import { listingStatus, type ListingAction } from "../business/listing-manage";

function formatListingPrice(
  l: NonNullable<ReturnType<ListingActionsModel["getSnapshot"]>["listing"]>,
) {
  if (l.type === "SELL") {
    return l.price !== undefined ? `${l.price.toLocaleString("vi-VN")} vnđ` : "Chưa có giá";
  }
  if (l.type === "BUY") {
    return l.budget !== undefined && l.budget !== null
      ? `Ngân sách ≤ ${l.budget.toLocaleString("vi-VN")} vnđ`
      : "Tìm mua · Thỏa thuận ngân sách";
  }
  return l.exchangeWanted ? `Trao đổi: ${l.exchangeWanted}` : "Trao đổi";
}

function statusTheme(status: string) {
  if (status === "OPEN") return { bg: colors.successBg, fg: colors.success, dot: colors.success };
  if (status === "COMPLETED") return { bg: "#EFF6FF", fg: "#1D4ED8", dot: "#2563EB" };
  if (status === "REMOVED") return { bg: colors.dangerBg, fg: colors.danger, dot: colors.danger };
  return { bg: colors.surfaceMuted, fg: colors.textSecondary, dot: colors.textMuted };
}

export function ManageListingScreen({
  id,
  model,
  onEdit,
  onBack,
}: {
  id: string;
  model: ListingActionsModel;
  onEdit(id: string): void;
  onBack(): void;
}) {
  const s = useSyncExternalStore(model.subscribe, model.getSnapshot);

  useEffect(() => {
    void model.load(id);
  }, [id, model]);

  const l = s.listing;

  function action(a: ListingAction) {
    if (!l) return;
    const label =
      a === "COMPLETE"
        ? l.type === "SELL"
          ? "Đánh dấu đã bán"
          : l.type === "BUY"
            ? "Đánh dấu đã tìm được"
            : "Đánh dấu đã trao đổi"
        : a === "CLOSE"
          ? "Tạm đóng tin"
          : "Xóa tin đăng";
    Alert.alert(
      `${label}?`,
      a === "COMPLETE"
        ? "Tin đăng sẽ chuyển sang trạng thái Đã hoàn tất."
        : a === "CLOSE"
          ? "Tin đăng sẽ tạm ẩn khỏi danh sách hiển thị công khai."
          : "Tin đăng sẽ bị gỡ khỏi danh sách công khai và không thể mở lại.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Xác nhận",
          style: a === "REMOVE" ? "destructive" : "default",
          onPress: () => {
            void model.act(a);
          },
        },
      ],
    );
  }

  const completeLabel = l
    ? l.type === "SELL"
      ? "Đã bán"
      : l.type === "BUY"
        ? "Đã tìm được"
        : "Đã trao đổi"
    : "Hoàn tất";

  const theme = l ? statusTheme(l.lifecycle.status) : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          disabled={s.busy}
          onPress={onBack}
          hitSlop={8}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Chi tiết quản lý tin
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tải lại trạng thái tin"
          disabled={s.busy || s.uncertain}
          onPress={() => {
            void model.load(id);
          }}
          hitSlop={8}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Text style={styles.refreshGlyph}>↻</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={s.busy && !!l}
            tintColor={colors.primary}
            colors={[colors.primary]}
            onRefresh={() => {
              if (!s.uncertain) void model.load(id);
            }}
          />
        }
      >
        {s.busy && !l && (
          <View style={styles.loadingPanel}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.muted}>Đang tải thông tin tin đăng…</Text>
          </View>
        )}

        {!!s.message && (
          <View style={styles.noticeBox}>
            <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
              {s.message}
            </Text>
          </View>
        )}

        {l && theme && (
          <>
            <View style={styles.card}>
              <View style={styles.heroWrap}>
                {l.images[0] ? (
                  <Image
                    source={{ uri: l.images[0].url }}
                    accessibilityLabel="Ảnh tin đăng"
                    style={styles.heroImage}
                  />
                ) : (
                  <View style={styles.heroPlaceholder}>
                    <HomeIcon name="list" color={colors.textMuted} size={28} />
                    <Text style={styles.muted}>Chưa có ảnh đính kèm</Text>
                  </View>
                )}
                {l.images.length > 1 ? (
                  <View style={styles.galleryPill}>
                    <Text style={styles.galleryPillText}>{l.images.length} ảnh</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.cardBody}>
                <View style={styles.statusRow}>
                  <View style={[styles.badge, { backgroundColor: theme.bg }]}>
                    <View style={[styles.badgeDot, { backgroundColor: theme.dot }]} />
                    <Text style={[styles.badgeText, { color: theme.fg }]}>
                      {l.lifecycle.status === "OPEN" ? "Đang hiển thị" : listingStatus(l)}
                    </Text>
                  </View>
                  <Text style={styles.typeTag}>
                    {l.type === "SELL" ? "Tin bán" : l.type === "BUY" ? "Tìm mua" : "Trao đổi"}
                  </Text>
                </View>

                <Text accessibilityRole="header" style={styles.title}>
                  {l.title}
                </Text>

                <Text style={styles.price}>{formatListingPrice(l)}</Text>

                <View style={styles.metaRow}>
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillText}>{l.category.name}</Text>
                  </View>
                  <View style={styles.metaPill}>
                    <HomeIcon name="pin" color={colors.textSecondary} size={12} />
                    <Text style={styles.metaPillText}>{l.area.name}</Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <Text style={styles.descLabel}>Mô tả sản phẩm</Text>
                <Text style={styles.body}>{l.description}</Text>
              </View>
            </View>

            <View style={styles.actionCard}>
              <Text style={styles.actionCardTitle}>Cập nhật trạng thái</Text>

              {s.uncertain ? (
                <AuthButton
                  label="Đối chiếu thao tác trước"
                  loading={s.busy}
                  onPress={() => {
                    void model.act("REMOVE");
                  }}
                />
              ) : (
                <>
                  {l.lifecycle.status === "OPEN" && (
                    <View style={styles.quickRow}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={s.busy}
                        onPress={() => action("COMPLETE")}
                        style={({ pressed }) => [
                          styles.quickBtn,
                          styles.completeBtn,
                          s.busy && styles.disabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.completeBtnText}>✓ {completeLabel}</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        disabled={s.busy}
                        onPress={() => action("CLOSE")}
                        style={({ pressed }) => [
                          styles.quickBtn,
                          styles.closeBtn,
                          s.busy && styles.disabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.closeBtnText}>Tạm đóng tin</Text>
                      </Pressable>
                    </View>
                  )}

                  {l.lifecycle.status !== "REMOVED" ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={s.busy}
                      onPress={() => action("REMOVE")}
                      style={({ pressed }) => [
                        styles.removeBtn,
                        s.busy && styles.disabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.removeBtnText}>Xóa / Gỡ tin đăng</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.muted}>
                      Tin đăng này đã bị gỡ khỏi danh sách công khai.
                    </Text>
                  )}
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {l && l.lifecycle.status === "OPEN" && !s.uncertain ? (
        <View style={styles.stickyFooter}>
          <AuthButton
            label="Chỉnh sửa tin đăng"
            disabled={s.busy}
            onPress={() => onEdit(l.id)}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 20, color: colors.textPrimary, fontWeight: "600" },
  refreshGlyph: { fontSize: 19, color: colors.textSecondary, fontWeight: "600" },
  headerTitle: { flex: 1, fontSize: 17.5, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  content: {
    padding: 14,
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 28,
  },
  loadingPanel: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 26,
    alignItems: "center",
    gap: 10,
  },
  noticeBox: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
  },
  noticeText: { color: colors.primaryText, fontSize: 13.5, lineHeight: 19 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  heroWrap: { position: "relative" },
  heroImage: { width: "100%", height: 210, backgroundColor: colors.surfaceMuted },
  heroPlaceholder: {
    width: "100%",
    height: 120,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  galleryPill: {
    position: "absolute",
    bottom: 10,
    right: 10,
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  galleryPillText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  cardBody: { padding: 16, gap: 10 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 3.5 },
  badgeText: { fontSize: 12, fontWeight: "700" },
  typeTag: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primaryText,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", color: colors.textPrimary },
  price: { fontSize: 19, fontWeight: "800", color: colors.primary },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaPillText: { fontSize: 12, color: colors.textSecondary, fontWeight: "500" },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: 2 },
  descLabel: { fontSize: 13.5, fontWeight: "700", color: colors.textPrimary },
  body: { fontSize: 14, lineHeight: 21, color: "#3A3A3A" },
  muted: { fontSize: 13.5, color: colors.textSecondary },
  actionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  actionCardTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  quickRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  completeBtn: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: "#CBEBD7",
  },
  completeBtnText: { color: colors.success, fontSize: 13.5, fontWeight: "700" },
  closeBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  closeBtnText: { color: colors.textPrimary, fontSize: 13.5, fontWeight: "600" },
  removeBtn: {
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  removeBtnText: { color: colors.danger, fontSize: 13.5, fontWeight: "700" },
  stickyFooter: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
