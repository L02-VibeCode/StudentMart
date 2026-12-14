import { useEffect, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton } from "../../auth/presentation/auth-components";
import type { ListingActionsModel } from "../business/listing-edit-model";
import { listingStatus, type ListingAction } from "../business/listing-manage";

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
          ? "Đóng tin"
          : "Gỡ tin";
    Alert.alert(
      `${label}?`,
      a === "COMPLETE"
        ? "Đây là kết quả bạn tự xác nhận, không phải xác minh giao dịch của nền tảng."
        : "Đóng/gỡ tin không được tính là giao dịch hoàn tất.",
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

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          disabled={s.busy}
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Quản lý tin đăng
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {s.busy && (
          <View style={styles.row}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.muted}>Đang xử lý…</Text>
          </View>
        )}
        {!!s.message && (
          <View style={styles.noticeBox}>
            <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
              {s.message}
            </Text>
          </View>
        )}

        {l && (
          <>
            <View style={styles.card}>
              {l.images[0] && (
                <Image
                  source={{ uri: l.images[0].url }}
                  accessibilityLabel="Ảnh tin đăng"
                  style={styles.heroImage}
                />
              )}
              <View style={styles.titleRow}>
                <Text accessibilityRole="header" style={styles.title}>
                  {l.title}
                </Text>
                <View style={[styles.badge, l.lifecycle.status === "OPEN" && styles.badgeOpen]}>
                  <Text
                    style={[styles.badgeText, l.lifecycle.status === "OPEN" && styles.badgeTextOpen]}
                  >
                    {l.lifecycle.status === "OPEN" ? "• Đang hiển thị" : listingStatus(l)}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {l.category.name} · {l.area.name}
              </Text>
              <Text style={styles.body}>{l.description}</Text>
            </View>

            <View style={styles.actions}>
              {l.lifecycle.status === "OPEN" && !s.uncertain && (
                <>
                  <AuthButton label="Chỉnh sửa tin" disabled={s.busy} onPress={() => onEdit(l.id)} />
                  <AuthButton
                    variant="secondary"
                    label={
                      l.type === "SELL"
                        ? "Đánh dấu đã bán"
                        : l.type === "BUY"
                          ? "Đánh dấu đã tìm được"
                          : "Đánh dấu đã trao đổi"
                    }
                    disabled={s.busy}
                    onPress={() => action("COMPLETE")}
                  />
                  <AuthButton
                    variant="secondary"
                    label="Đóng tin"
                    disabled={s.busy}
                    onPress={() => action("CLOSE")}
                  />
                </>
              )}
              {l.lifecycle.status !== "REMOVED" && !s.uncertain && (
                <AuthButton
                  variant="danger"
                  label="Xóa / Gỡ tin"
                  disabled={s.busy}
                  onPress={() => action("REMOVE")}
                />
              )}
            </View>
          </>
        )}

        <View style={styles.actions}>
          {s.uncertain ? (
            <AuthButton
              label="Đối chiếu thao tác trước"
              loading={s.busy}
              onPress={() => {
                void model.act("REMOVE");
              }}
            />
          ) : (
            <AuthButton
              variant="secondary"
              label="Tải lại trạng thái"
              disabled={s.busy}
              onPress={() => {
                void model.load(id);
              }}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 20, color: colors.textPrimary, fontWeight: "600" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingBottom: 28,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  heroImage: { width: "100%", height: 200, borderRadius: radius.md, backgroundColor: "#EFEFEF" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  title: { flex: 1, fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  badgeOpen: { backgroundColor: colors.successBg },
  badgeText: { fontSize: 11.5, fontWeight: "600", color: colors.textSecondary },
  badgeTextOpen: { color: colors.success },
  meta: { fontSize: 13, color: colors.textSecondary },
  body: { fontSize: 14, lineHeight: 21, color: "#3A3A3A" },
  muted: { fontSize: 13.5, color: colors.textSecondary },
  noticeBox: {
    backgroundColor: colors.primarySoft,
    padding: 12,
    borderRadius: radius.md,
  },
  noticeText: { color: colors.primaryText, fontSize: 13.5 },
  actions: { gap: 10 },
});
