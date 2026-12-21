import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthError } from "../../auth/business/auth";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import type { NotificationPreferences } from "../../notifications/business/notifications";

const PREF_ROWS: { key: keyof NotificationPreferences; title: string; subtitle: string }[] = [
  {
    key: "messages",
    title: "Tin nhắn mới",
    subtitle: "Nhận thông báo khi có người nhắn tin về tin đăng của bạn.",
  },
  {
    key: "listings",
    title: "Cập nhật tin đăng",
    subtitle: "Thông báo trạng thái đăng tin, chỉnh sửa hoặc hoàn tất.",
  },
  {
    key: "account",
    title: "Tài khoản & bảo mật",
    subtitle: "Xác thực email trường, cập nhật hồ sơ và thông báo tài khoản.",
  },
];

const DEFAULT_PREFS: NotificationPreferences = {
  messages: true,
  listings: true,
  account: true,
};

export function NotificationSettingsScreen({
  loadPreferences,
  savePreferences,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  loadPreferences(): Promise<NotificationPreferences>;
  savePreferences(patch: Partial<NotificationPreferences>): Promise<NotificationPreferences>;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof NotificationPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRef = useRef(loadPreferences);
  loadRef.current = loadPreferences;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await loadRef.current();
      setPrefs(next);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Chưa tải được cài đặt thông báo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(key: keyof NotificationPreferences, nextValue: boolean) {
    if (savingKey) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: nextValue });
    setSavingKey(key);
    setError(null);
    try {
      const confirmed = await savePreferences({ [key]: nextValue });
      setPrefs(confirmed);
    } catch (err) {
      setPrefs(previous);
      setError(err instanceof AuthError ? err.message : "Chưa lưu được thay đổi. Vui lòng thử lại.");
    } finally {
      setSavingKey(null);
    }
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
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Cài đặt thông báo
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Đang tải cài đặt thông báo...</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {PREF_ROWS.map((row, index) => (
              <View key={row.key} style={[styles.row, index > 0 && styles.divider]}>
                <View style={styles.copy}>
                  <Text style={styles.title}>{row.title}</Text>
                  <Text style={styles.subtitle}>{row.subtitle}</Text>
                </View>
                <Switch
                  value={prefs[row.key]}
                  disabled={savingKey !== null}
                  onValueChange={nextValue => void toggle(row.key, nextValue)}
                  trackColor={{ false: "#D4D4D4", true: colors.primarySoftBorder }}
                  thumbColor={prefs[row.key] ? colors.primary : "#F4F4F4"}
                />
              </View>
            ))}
          </View>
        )}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void load()}
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.retryText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : null}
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
  backArrow: { fontSize: 22, color: colors.textPrimary, fontWeight: "700" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: { padding: 16, gap: 12, maxWidth: 520, width: "100%", alignSelf: "center" },
  loadingBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  loadingText: { fontSize: 13, color: colors.textSecondary },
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
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
    alignItems: "flex-start",
  },
  errorText: { fontSize: 13, color: colors.danger },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  retryText: { fontSize: 12.5, fontWeight: "600", color: colors.textPrimary },
});
