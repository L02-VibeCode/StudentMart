import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator,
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
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { SchoolVerificationModel } from "../business/school-verification";

type Props = {
  model: SchoolVerificationModel;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  unreadChatCount?: number;
};

function formatSeconds(total: number) {
  const safe = Math.max(0, total);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function SchoolVerificationScreen({
  model,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: Props) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [clock, setClock] = useState(Date.now);

  useEffect(() => {
    void model.load();
  }, [model]);

  useEffect(() => {
    if (state.step !== "otp" && state.retryUntil <= Date.now()) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.step, state.retryUntil, state.challenge?.id]);

  const expiresAtMs = state.challenge ? Date.parse(state.challenge.expiresAt) : 0;
  const resendAtMs = Math.max(
    state.retryUntil,
    state.challenge ? Date.parse(state.challenge.resendAvailableAt) || 0 : 0,
  );
  const ttlSeconds = Number.isFinite(expiresAtMs)
    ? Math.max(0, Math.ceil((expiresAtMs - clock) / 1000))
    : 0;
  const resendSeconds = Math.max(0, Math.ceil((resendAtMs - clock) / 1000));
  const otpExpired =
    state.errorCode === "OTP_EXPIRED" ||
    (state.step === "otp" && !!state.challenge && ttlSeconds === 0);
  const unsupportedDomain = state.errorCode === "UNSUPPORTED_SCHOOL_DOMAIN";

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại hồ sơ"
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          >
            <Text style={styles.backMark}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.headerTitle}>
            Xác thực email trường
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>
            {state.loadStatus === "loading" || state.loadStatus === "idle" ? (
              <View style={styles.loadingCard}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.helper}>Đang tải trạng thái xác thực…</Text>
              </View>
            ) : state.loadStatus === "error" ? (
              <View style={styles.loadingCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {state.errorMessage}
                </Text>
                <AuthButton
                  label="Thử tải lại"
                  onPress={() => {
                    void model.load();
                  }}
                />
              </View>
            ) : state.step === "email" ? (
              <>
                <View style={styles.stepRow}>
                  <View style={styles.iconCircle}>
                    <HomeIcon name="mail" color={colors.primary} size={22} />
                  </View>
                  <Text style={styles.stepLabel}>Bước 1/2 · Email trường</Text>
                </View>

                <Text style={styles.title}>Thêm email trường của bạn</Text>
                <Text style={styles.subtitle}>
                  Xác nhận quyền truy cập email do trường cấp để thêm nhãn vào hồ sơ.
                </Text>

                <View style={styles.field}>
                  <Text style={styles.label}>Email trường</Text>
                  <View style={[styles.inputWrap, !!state.errorMessage && styles.inputError]}>
                    <TextInput
                      value={state.email}
                      onChangeText={model.setEmail}
                      placeholder="mssv@gm.uit.edu.vn"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!state.busy}
                      style={styles.input}
                    />
                    {!!state.errorMessage && (
                      <HomeIcon name="alert" color={colors.danger} size={18} />
                    )}
                  </View>
                  {state.errorMessage ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      {state.errorMessage}
                    </Text>
                  ) : (
                    <Text style={styles.helper}>
                      Dùng email do trường cấp, ví dụ: mssv@gm.uit.edu.vn
                    </Text>
                  )}
                </View>

                <View style={styles.infoBox}>
                  <HomeIcon name="alert" color={colors.primary} size={17} />
                  <View style={styles.infoCopy}>
                    <Text style={styles.infoTitle}>Email không hiển thị công khai</Text>
                    <Text style={styles.infoText}>
                      Email chỉ dùng để xác thực. Nếu đổi email, bạn cần xác thực lại.
                    </Text>
                  </View>
                </View>

                <AuthButton
                  label={
                    state.busy
                      ? "Đang gửi mã…"
                      : unsupportedDomain
                        ? "Nhập email trường khác"
                        : resendSeconds > 0
                          ? `Gửi lại sau ${formatSeconds(resendSeconds)}`
                          : "Gửi mã xác thực"
                  }
                  loading={state.busy}
                  disabled={!unsupportedDomain && resendSeconds > 0}
                  onPress={() => {
                    if (unsupportedDomain) {
                      model.setEmail("");
                    } else {
                      void model.requestChallenge();
                    }
                  }}
                />
                <AuthButton variant="secondary" label="Để sau, về hồ sơ" onPress={onBack} />

                <Text style={styles.helperCenter}>
                  Xác thực là tùy chọn. Bạn vẫn có thể đăng tin và chat khi chưa xác thực.
                </Text>
              </>
            ) : state.step === "otp" && state.challenge ? (
              <>
                <View style={styles.stepRow}>
                  <View style={styles.iconCircle}>
                    <HomeIcon name="mail" color={colors.primary} size={22} />
                  </View>
                  <Text style={styles.stepLabel}>Bước 2/2 · Nhập mã</Text>
                </View>

                <Text style={styles.title}>Nhập mã xác thực</Text>
                <Text style={styles.subtitle}>
                  Nhập mã OTP gồm 6 chữ số đã được gửi tới email trường của bạn.
                </Text>

                <View style={styles.maskedBox}>
                  <Text style={styles.helper}>Email đang xác thực</Text>
                  <Text style={styles.maskedEmail}>{state.challenge.maskedEmail}</Text>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Mã xác thực (6 chữ số)</Text>
                  <View
                    style={[
                      styles.inputWrap,
                      styles.otpWrap,
                      (!!state.errorMessage || otpExpired) && styles.inputError,
                    ]}
                  >
                    <TextInput
                      value={state.otp}
                      onChangeText={model.setOtp}
                      placeholder="Nhập 6 chữ số"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                      editable={!state.busy}
                      style={[styles.input, styles.otpInput]}
                    />
                    {(!!state.errorMessage || otpExpired) && (
                      <HomeIcon name="alert" color={colors.danger} size={18} />
                    )}
                  </View>
                  {state.errorMessage ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      {state.errorMessage}
                    </Text>
                  ) : otpExpired ? (
                    <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                      Mã đã hết hạn. Gửi lại mã để bắt đầu lượt xác thực mới.
                    </Text>
                  ) : (
                    <Text style={styles.helper}>
                      Mã có hiệu lực trong {formatSeconds(ttlSeconds)} · Còn{" "}
                      {state.challenge.attemptsRemaining} lượt thử
                    </Text>
                  )}
                </View>

                <AuthButton
                  label={
                    state.busy
                      ? "Đang xác thực…"
                      : otpExpired
                        ? resendSeconds > 0
                          ? `Gửi lại mã sau ${formatSeconds(resendSeconds)}`
                          : "Gửi lại mã xác thực"
                        : state.errorCode === "OTP_INVALID"
                          ? "Xác thực lại"
                          : "Xác thực email"
                  }
                  loading={state.busy}
                  disabled={otpExpired ? resendSeconds > 0 || !state.email : state.otp.length !== 6}
                  onPress={() => {
                    if (otpExpired) {
                      if (state.email) void model.requestChallenge(state.email);
                      else model.startChangeEmail();
                    } else {
                      void model.verifyOtp();
                    }
                  }}
                />

                <Pressable
                  accessibilityRole="button"
                  disabled={state.busy || resendSeconds > 0 || !state.email}
                  onPress={() => {
                    void model.requestChallenge(state.email);
                  }}
                  style={styles.centerLink}
                >
                  <Text
                    style={[
                      styles.resendText,
                      resendSeconds === 0 && !!state.email && styles.resendActive,
                    ]}
                  >
                    {resendSeconds > 0
                      ? `Gửi lại mã sau ${formatSeconds(resendSeconds)}`
                      : "Gửi lại mã xác thực"}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={state.busy}
                  onPress={model.startChangeEmail}
                  style={styles.centerLink}
                >
                  <Text style={styles.changeEmailText}>Đổi email trường</Text>
                </Pressable>
              </>
            ) : (
              <View style={styles.successWrap}>
                <View style={styles.successCircle}>
                  <HomeIcon name="check" color={colors.success} size={28} />
                </View>
                <Text style={styles.successTitle}>Xác thực thành công!</Text>
                <Text style={styles.successSub}>
                  Hồ sơ của bạn đã được máy chủ ghi nhận nhãn xác thực email trường.
                </Text>
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedBadgeText}>• Đã xác thực email trường</Text>
                </View>

                <View style={styles.verifiedCard}>
                  <Text style={styles.label}>Trường đã xác thực</Text>
                  <Text style={styles.maskedEmail}>
                    {state.verification.school?.name ?? "Đã xác thực"}
                  </Text>
                  {!!state.verification.verifiedAt && (
                    <Text style={styles.helper}>
                      Xác thực lúc:{" "}
                      {new Date(state.verification.verifiedAt).toLocaleString("vi-VN")}
                    </Text>
                  )}
                  <Text style={styles.helper}>
                    Nhãn xác nhận quyền truy cập email trường tại thời điểm xác thực; không bảo đảm
                    uy tín hoặc chất lượng hàng.
                  </Text>
                </View>

                <View style={styles.infoBox}>
                  <HomeIcon name="alert" color={colors.primary} size={17} />
                  <View style={styles.infoCopy}>
                    <Text style={styles.infoTitle}>Email chỉ dùng để xác thực</Text>
                    <Text style={styles.infoText}>
                      Không hiển thị công khai. Đổi email cần xác thực lại để nhận nhãn cho email
                      mới.
                    </Text>
                  </View>
                </View>

                <View style={styles.successActions}>
                  <AuthButton label="Quay về hồ sơ" onPress={onBack} />
                  <AuthButton
                    variant="secondary"
                    label="Đổi email trường"
                    onPress={model.startChangeEmail}
                  />
                </View>
              </View>
            )}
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
  safe: { flex: 1, backgroundColor: colors.surface },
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
  backButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  backMark: { color: colors.textPrimary, fontSize: 28, lineHeight: 32, marginTop: -2 },
  headerTitle: { flex: 1, color: colors.textPrimary, fontSize: 18, fontWeight: "700" },
  pressed: { opacity: 0.72 },
  page: { flexGrow: 1, alignItems: "center", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 },
  content: { width: "100%", maxWidth: 460, gap: 14 },
  loadingCard: {
    padding: 20,
    gap: 12,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: { fontSize: 12.5, color: colors.textMuted, fontWeight: "600" },
  title: { fontSize: 21, fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  field: { gap: 7 },
  label: { fontSize: 13.5, fontWeight: "600", color: colors.textPrimary },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
    backgroundColor: colors.surface,
    gap: 8,
  },
  otpWrap: { borderColor: colors.primary, borderWidth: 1.5 },
  inputError: { borderColor: colors.danger, borderWidth: 1.5 },
  input: { flex: 1, fontSize: 15, color: colors.textPrimary, paddingVertical: 10 },
  otpInput: { letterSpacing: 6, fontWeight: "700", fontSize: 18 },
  helper: { fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  helperCenter: { fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: "center" },
  errorText: { fontSize: 12.5, lineHeight: 18, color: colors.danger },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 13,
    backgroundColor: colors.warningBg,
    borderRadius: radius.md,
  },
  infoCopy: { flex: 1, gap: 3 },
  infoTitle: { fontSize: 13, fontWeight: "700", color: colors.warningText },
  infoText: { fontSize: 12.5, lineHeight: 18, color: colors.warningText },
  maskedBox: { gap: 3 },
  maskedEmail: { fontSize: 14.5, fontWeight: "700", color: colors.textPrimary },
  centerLink: { alignItems: "center", paddingVertical: 6 },
  resendText: { fontSize: 13, color: colors.textMuted },
  resendActive: { color: colors.primary, fontWeight: "700" },
  changeEmailText: { fontSize: 13.5, fontWeight: "700", color: colors.primary },
  successWrap: { alignItems: "center", gap: 14, width: "100%" },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  successTitle: { fontSize: 22, fontWeight: "700", color: colors.textPrimary },
  successSub: { fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, textAlign: "center" },
  verifiedBadge: {
    backgroundColor: colors.successBg,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  verifiedBadgeText: { color: colors.success, fontSize: 13, fontWeight: "700" },
  verifiedCard: {
    width: "100%",
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 6,
  },
  successActions: { width: "100%", gap: 10, marginTop: 4 },
});
