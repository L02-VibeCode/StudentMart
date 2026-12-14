import { useSyncExternalStore } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import type { MockSafetyStore, NotificationPrefs } from "../data/mock-safety-store";

const PREF_ROWS: { key: keyof NotificationPrefs; title: string; subtitle: string }[] = [
  {
    key: "messages",
    title: "Tin nhắn mới",
    subtitle: "Nhận thông báo khi có người nhắn tin về tin đăng của bạn.",
  },
  {
    key: "listings",
    title: "Cập nhật tin đăng",
    subtitle: "Thông báo trạng thái duyệt tin, chỉnh sửa hoặc hoàn tất.",
  },
  {
    key: "account",
    title: "Tài khoản & bảo mật",
    subtitle: "Xác thực email trường, thay đổi mật khẩu và cảnh báo đăng nhập.",
  },
];

export function NotificationSettingsScreen({
  store,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  store: MockSafetyStore;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const { prefs } = useSyncExternalStore(store.subscribe, store.getSnapshot);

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
          Cài đặt thông báo
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          {PREF_ROWS.map((row, index) => (
            <View key={row.key} style={[styles.row, index > 0 && styles.divider]}>
              <View style={styles.copy}>
                <Text style={styles.title}>{row.title}</Text>
                <Text style={styles.subtitle}>{row.subtitle}</Text>
              </View>
              <Switch
                value={prefs[row.key]}
                onValueChange={() => store.togglePref(row.key)}
                trackColor={{ false: "#D4D4D4", true: colors.primarySoftBorder }}
                thumbColor={prefs[row.key] ? colors.primary : "#F4F4F4"}
              />
            </View>
          ))}
        </View>
      </ScrollView>

      <BottomNavigation
        active="profile"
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
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  backArrow: { fontSize: 28, color: colors.textPrimary, lineHeight: 32, marginTop: -2 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: { padding: 16, maxWidth: 520, width: "100%", alignSelf: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  copy: { flex: 1, gap: 3 },
  title: { fontSize: 15, fontWeight: "600", color: colors.textPrimary },
  subtitle: { fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
});
