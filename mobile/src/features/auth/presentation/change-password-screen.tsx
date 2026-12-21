import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { AuthError } from "../business/auth";
import type { PasswordApi } from "../data/password-api";
import { AuthButton, AuthField } from "./auth-components";

export function ChangePasswordScreen({
  api,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: {
  api: PasswordApi;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat(): void;
  onProfile(): void;
  unreadChatCount?: number;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit() {
    if (Array.from(currentPassword).length < 8) {
      setError("Vui lòng nhập mật khẩu hiện tại (từ 8 ký tự).");
      setSuccess("");
      return;
    }
    const newLen = Array.from(newPassword).length;
    if (newLen < 8 || newLen > 128) {
      setError("Mật khẩu mới cần từ 8 đến 128 ký tự.");
      setSuccess("");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Mật khẩu mới phải khác mật khẩu hiện tại.");
      setSuccess("");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      setSuccess("");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Đã đổi mật khẩu thành công. Các thiết bị khác đã được đăng xuất.");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Chưa đổi được mật khẩu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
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
            Đổi mật khẩu
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        >
          {!!success && (
            <View style={styles.successBox} accessibilityRole="alert">
              <Text style={styles.successText}>{success}</Text>
            </View>
          )}
          {!!error && (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.card}>
            <AuthField
              label="Mật khẩu hiện tại"
              placeholder="Nhập mật khẩu hiện tại"
              password
              value={currentPassword}
              editable={!busy}
              onChangeText={setCurrentPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
            />

            <AuthField
              label="Mật khẩu mới"
              placeholder="Nhập mật khẩu mới (từ 8 ký tự)"
              password
              value={newPassword}
              editable={!busy}
              onChangeText={setNewPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
            />

            <AuthField
              label="Xác nhận mật khẩu mới"
              placeholder="Nhập lại mật khẩu mới"
              password
              value={confirmPassword}
              editable={!busy}
              onChangeText={setConfirmPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
            />

            <View style={styles.btnWrap}>
              <AuthButton
                label={busy ? "Đang lưu…" : "Lưu mật khẩu mới"}
                loading={busy}
                onPress={() => {
                  void submit();
                }}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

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
  flex: { flex: 1 },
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 20, color: colors.textPrimary, fontWeight: "700" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  pressed: { opacity: 0.78 },
  content: { padding: 16, gap: 14, maxWidth: 520, width: "100%", alignSelf: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 14,
  },
  btnWrap: { marginTop: 4 },
  successBox: {
    backgroundColor: colors.successBg,
    borderRadius: radius.md,
    padding: 12,
  },
  successText: { color: colors.success, fontSize: 13.5, fontWeight: "600", lineHeight: 19 },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: 12,
  },
  errorText: { color: colors.danger, fontSize: 13.5, lineHeight: 19 },
});
