import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";

export type ReportTarget = {
  kind: "listing" | "account";
  title: string;
  meta: string;
};

const REASONS = ["Lừa đảo", "Hàng cấm", "Spam / trùng lặp", "Lý do khác"] as const;

export function ReportScreen({
  initialTarget,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  initialTarget?: ReportTarget;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const [kind, setKind] = useState<"listing" | "account">(initialTarget?.kind ?? "listing");
  const [targetText, setTargetText] = useState(
    initialTarget?.title ?? "Máy tính Casio fx-580VN X",
  );
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const meta = initialTarget?.meta ?? "Tin #TD10248 · Người đăng: Minh Anh";

  function handleSubmit() {
    if (!targetText.trim()) {
      Alert.alert("Thiếu thông tin", "Vui lòng nhập tên hoặc liên kết cần báo cáo.");
      return;
    }
    setSubmitted(true);
    Alert.alert(
      "Đã gửi báo cáo",
      "Cảm ơn bạn đã giúp StudentMart giữ cộng đồng an toàn. Chúng tôi sẽ xem xét báo cáo của bạn.",
      [{ text: "Đóng", onPress: onBack }],
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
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
            Báo cáo vi phạm
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.subtitle}>
            Giúp StudentMart giữ cộng đồng mua bán an toàn. Hãy cho chúng tôi biết vấn đề bạn gặp
            phải.
          </Text>

          <View style={styles.section}>
            <Text style={styles.label}>Bạn muốn báo cáo điều gì?</Text>
            <View style={styles.toggleRow}>
              {(
                [
                  ["listing", "Tin đăng"],
                  ["account", "Tài khoản"],
                ] as const
              ).map(([value, label]) => {
                const active = kind === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setKind(value)}
                    style={[styles.togglePill, active && styles.togglePillActive]}
                  >
                    <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>
              {kind === "listing" ? "Tên hoặc liên kết tin đăng" : "Tên tài khoản bị báo cáo"}
            </Text>
            <TextInput
              value={targetText}
              onChangeText={setTargetText}
              placeholder={kind === "listing" ? "Nhập tên tin đăng" : "Nhập tên tài khoản"}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.meta}>{meta}</Text>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Lý do báo cáo</Text>
              <Text style={styles.hintRight}>Chọn một lý do</Text>
            </View>
            <View style={styles.reasonsGrid}>
              {REASONS.map(item => {
                const active = reason === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setReason(item)}
                    style={[styles.reasonChip, active && styles.reasonChipActive]}
                  >
                    <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Mô tả bổ sung</Text>
              <Text style={styles.hintRight}>Không bắt buộc</Text>
            </View>
            <TextInput
              value={details}
              onChangeText={v => setDetails(v.slice(0, 500))}
              placeholder="Mô tả chi tiết vấn đề bạn gặp phải..."
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              style={[styles.input, styles.textarea]}
            />
            <View style={styles.labelRow}>
              <Text style={styles.meta}>Không nhập thông tin cá nhân nhạy cảm.</Text>
              <Text style={styles.meta}>{details.length}/500</Text>
            </View>
          </View>

          <View style={{ marginTop: 4 }}>
            <AuthButton
              label={submitted ? "Đã gửi báo cáo" : "Gửi báo cáo"}
              disabled={submitted}
              onPress={handleSubmit}
            />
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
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
  headerTitle: { fontSize: 19, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: {
    padding: 16,
    gap: 18,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingBottom: 28,
  },
  subtitle: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  section: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  hintRight: { fontSize: 12, color: colors.textMuted },
  toggleRow: { flexDirection: "row", gap: 10 },
  togglePill: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  togglePillActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  toggleText: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  toggleTextActive: { color: colors.primary, fontWeight: "700" },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: colors.textPrimary,
    minHeight: 48,
  },
  textarea: { minHeight: 112 },
  meta: { fontSize: 12, color: colors.textMuted },
  reasonsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  reasonChip: {
    width: "48%",
    flexGrow: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  reasonChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  reasonText: { fontSize: 13.5, fontWeight: "500", color: colors.textPrimary, textAlign: "center" },
  reasonTextActive: { color: colors.primary, fontWeight: "700" },
});
