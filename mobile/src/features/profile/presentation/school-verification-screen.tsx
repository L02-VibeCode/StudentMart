import { useEffect, useState } from "react";
import {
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

type Props = {
  verified: boolean;
  onVerifiedDemo?: () => void;
  onBack(): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onChat?: () => void;
  onProfile(): void;
  unreadChatCount?: number;
};

type Step = "email" | "otp" | "success";
type EmailErrorKind = null | "invalid" | "unsupported";
type OtpErrorKind = null | "wrong" | "expired";

const DEMO_OTP = "123456";

function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  return `${local[0]}***@${domain}`;
}

function formatSeconds(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function SchoolVerificationScreen({
  verified,
  onVerifiedDemo,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onChat,
  onProfile,
  unreadChatCount = 0,
}: Props) {
  const [step, setStep] = useState<Step>(verified ? "success" : "email");
  const [email, setEmail] = useState("linh.nguyen@gm.uit.edu.vn");
  const [emailError, setEmailError] = useState<EmailErrorKind>(null);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<OtpErrorKind>(null);
  const [ttl, setTtl] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(30);

  useEffect(() => {
    if (step !== "otp") return;
    const timer = setInterval(() => {
      setTtl(prev => (prev > 0 ? prev - 1 : 0));
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (step === "otp" && ttl === 0) setOtpError("expired");
  }, [step, ttl]);

  function handleSendOtp() {
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("invalid");
      return;
    }
    if (!trimmed.endsWith(".edu.vn")) {
      setEmailError("unsupported");
      return;
    }
    setEmail(trimmed);
    setEmailError(null);
    setOtp("");
    setOtpError(null);
    setTtl(300);
    setResendCooldown(30);
    setStep("otp");
  }

  function handleVerifyOtp() {
    if (ttl === 0) {
      setOtpError("expired");
      return;
    }
    if (otp.trim() !== DEMO_OTP) {
      setOtpError("wrong");
      return;
    }
    setOtpError(null);
    onVerifiedDemo?.();
    setStep("success");
  }

  function handleResend() {
    setOtp("");
    setOtpError(null);
    setTtl(300);
    setResendCooldown(30);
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
            {step === "email" && (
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
                  <View
                    style={[
                      styles.inputWrap,
                      emailError !== null && styles.inputError,
                    ]}
                  >
                    <TextInput
                      value={email}
                      onChangeText={v => {
                        setEmail(v);
                        setEmailError(null);
                      }}
                      placeholder="mssv@gm.uit.edu.vn"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    {emailError !== null && (
                      <HomeIcon name="alert" color={colors.danger} size={18} />
                    )}
                  </View>
                  {emailError === "invalid" ? (
                    <Text style={styles.errorText}>
                      Email chưa đúng định dạng. Nhập đầy đủ tên và tên miền, ví dụ:
                      mssv@gm.uit.edu.vn
                    </Text>
                  ) : emailError === "unsupported" ? (
                    <Text style={styles.errorText}>
                      Tên miền này chưa được hỗ trợ. Thử email do trường cấp, ví dụ:
                      mssv@gm.uit.edu.vn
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
                    emailError === "unsupported" ? "Nhập email trường khác" : "Gửi mã xác thực"
                  }
                  onPress={() => {
                    if (emailError === "unsupported") {
                      setEmail("");
                      setEmailError(null);
                    } else {
                      handleSendOtp();
                    }
                  }}
                />
                <AuthButton variant="secondary" label="Để sau, về hồ sơ" onPress={onBack} />

                <Text style={styles.helperCenter}>
                  Xác thực là tùy chọn. Bạn vẫn có thể đăng tin và chat khi chưa xác thực.
                </Text>

                <View style={styles.demoBox}>
                  <Text style={styles.demoTitle}>Hướng dẫn demo · OTP {DEMO_OTP}</Text>
                  <Text style={styles.demoText}>
                    Không gửi email thật. Bấm “Gửi mã xác thực”, rồi nhập {DEMO_OTP} ở bước tiếp
                    theo.
                  </Text>
                </View>
              </>
            )}

            {step === "otp" && (
              <>
                <View style={styles.stepRow}>
                  <View style={styles.iconCircle}>
                    <HomeIcon name="mail" color={colors.primary} size={22} />
                  </View>
                  <Text style={styles.stepLabel}>Bước 2/2 · Nhập mã</Text>
                </View>

                <Text style={styles.title}>Nhập mã xác thực</Text>
                <Text style={styles.subtitle}>
                  Xác thực email trường bằng mã OTP gồm 6 chữ số. Trong demo, dùng mã {DEMO_OTP}.
                </Text>

                <View style={styles.maskedBox}>
                  <Text style={styles.helper}>Email đang xác thực</Text>
                  <Text style={styles.maskedEmail}>{maskEmail(email)}</Text>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Mã xác thực (6 chữ số)</Text>
                  <View
                    style={[
                      styles.inputWrap,
                      styles.otpWrap,
                      otpError !== null && styles.inputError,
                    ]}
                  >
                    <TextInput
                      value={otp}
                      onChangeText={v => {
                        setOtp(v.replace(/\D/g, "").slice(0, 6));
                        setOtpError(null);
                      }}
                      placeholder="123456"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[styles.input, styles.otpInput]}
                    />
                    {otpError !== null && (
                      <HomeIcon name="alert" color={colors.danger} size={18} />
                    )}
                  </View>
                  {otpError === "wrong" ? (
                    <Text style={styles.errorText}>
                      Mã chưa đúng. Kiểm tra và nhập lại 6 chữ số. Mã demo: {DEMO_OTP}
                    </Text>
                  ) : otpError === "expired" ? (
                    <Text style={styles.errorText}>
                      Mã đã hết hạn. Gửi lại mã để bắt đầu lượt xác thực mới.
                    </Text>
                  ) : (
                    <Text style={styles.helper}>Mã có hiệu lực trong {formatSeconds(ttl)}</Text>
                  )}
                </View>

                <AuthButton
                  label={
                    otpError === "expired"
                      ? "Gửi lại mã xác thực"
                      : otpError === "wrong"
                        ? "Xác thực lại"
                        : "Xác thực email"
                  }
                  onPress={otpError === "expired" ? handleResend : handleVerifyOtp}
                />

                <Pressable
                  accessibilityRole="button"
                  disabled={resendCooldown > 0}
                  onPress={handleResend}
                  style={styles.centerLink}
                >
                  <Text style={[styles.resendText, resendCooldown === 0 && styles.resendActive]}>
                    {resendCooldown > 0
                      ? `Gửi lại mã sau ${formatSeconds(resendCooldown)}`
                      : "Gửi lại mã xác thực"}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setStep("email")}
                  style={styles.centerLink}
                >
                  <Text style={styles.changeEmailText}>Đổi email trường</Text>
                </Pressable>

                <View style={styles.demoBox}>
                  <Text style={styles.demoTitle}>Hướng dẫn demo · OTP {DEMO_OTP}</Text>
                  <Text style={styles.demoText}>
                    Không có email thật được gửi. Gửi lại mã sẽ tạo lượt thử demo mới và bắt đầu lại
                    thời gian.
                  </Text>
                </View>
              </>
            )}

            {step === "success" && (
              <View style={styles.successWrap}>
                <View style={styles.successCircle}>
                  <HomeIcon name="check" color={colors.success} size={28} />
                </View>
                <Text style={styles.successTitle}>Xác thực thành công!</Text>
                <Text style={styles.successSub}>
                  Hồ sơ của bạn đã được thêm nhãn email trường trong bản demo.
                </Text>
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedBadgeText}>• Đã xác thực email trường</Text>
                </View>

                <View style={styles.verifiedCard}>
                  <Text style={styles.label}>Email trường đã xác thực</Text>
                  <Text style={styles.maskedEmail}>{maskEmail(email)}</Text>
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
                    onPress={() => setStep("email")}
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
  demoBox: {
    padding: 13,
    borderRadius: radius.md,
    backgroundColor: "#FFF7EF",
    borderWidth: 1,
    borderColor: colors.primarySoftBorder,
    gap: 4,
  },
  demoTitle: { fontSize: 12.5, fontWeight: "700", color: colors.primaryText },
  demoText: { fontSize: 12, lineHeight: 17, color: colors.textSecondary },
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
