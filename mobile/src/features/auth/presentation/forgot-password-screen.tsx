import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AuthError } from "../business/auth";
import type { PasswordApi, PasswordResetChallenge } from "../data/password-api";
import { AuthButton, AuthField, AuthLayout, styles } from "./auth-components";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordScreen({
  initialEmail = "",
  api,
  onBack,
  onCompleted,
}: {
  initialEmail?: string;
  api: PasswordApi;
  onBack(): void;
  onCompleted(email: string): void;
}) {
  const [step, setStep] = useState<"email" | "verify" | "done">("email");
  const [email, setEmail] = useState(initialEmail);
  const [challenge, setChallenge] = useState<PasswordResetChallenge | null>(null);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(Date.now);

  useEffect(() => {
    if (!challenge) return;
    const target = Date.parse(challenge.resendAvailableAt);
    if (!Number.isFinite(target) || target <= Date.now()) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  const resendSeconds = challenge
    ? Math.max(0, Math.ceil((Date.parse(challenge.resendAvailableAt) - clock) / 1000))
    : 0;

  async function sendOtp() {
    const trimmed = email.trim().toLowerCase();
    if (!EMAIL_RE.test(trimmed)) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await api.requestResetChallenge(trimmed);
      setEmail(trimmed);
      setChallenge(next);
      setCode("");
      setStep("verify");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Chưa gửi được mã xác thực. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!challenge) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Vui lòng nhập đủ 6 chữ số mã OTP đã gửi về email.");
      return;
    }
    const len = Array.from(newPassword).length;
    if (len < 8 || len > 128) {
      setError("Mật khẩu mới cần từ 8 đến 128 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.confirmReset(challenge.id, code.trim(), newPassword);
      setStep("done");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Chưa đặt lại được mật khẩu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    return (
      <AuthLayout
        title="Đặt lại mật khẩu thành công"
        subtitle="Mật khẩu mới đã được cập nhật. Bạn có thể đăng nhập lại ngay bây giờ."
        onBack={() => onCompleted(email)}
        backLabel="Quay lại đăng nhập"
      >
        <View style={styles.notice} accessibilityRole="alert">
          <Text style={styles.noticeText}>
            Tài khoản {email} đã đổi sang mật khẩu mới và đăng xuất khỏi các thiết bị cũ.
          </Text>
        </View>
        <AuthButton label="Đăng nhập ngay" onPress={() => onCompleted(email)} />
      </AuthLayout>
    );
  }

  if (step === "verify" && challenge) {
    return (
      <AuthLayout
        title="Nhập mã OTP & mật khẩu mới"
        subtitle={`Mã xác thực 6 chữ số đã được gửi tới ${challenge.maskedEmail}.`}
        onBack={() => {
          setError("");
          setStep("email");
        }}
        backLabel="Đổi email"
      >
        {!!error && (
          <View style={styles.errorPanel} accessibilityRole="alert">
            <Text style={styles.error}>{error}</Text>
          </View>
        )}

        <AuthField
          label="Mã xác thực (6 chữ số)"
          placeholder="Nhập 6 chữ số OTP"
          value={code}
          editable={!busy}
          onChangeText={value => setCode(value.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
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

        <View style={{ marginTop: 4 }}>
          <AuthButton
            label={busy ? "Đang cập nhật…" : "Đặt lại mật khẩu"}
            loading={busy}
            onPress={() => {
              void confirm();
            }}
          />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Chưa nhận được mã?</Text>
          <Pressable
            disabled={busy || resendSeconds > 0}
            accessibilityRole="button"
            onPress={() => {
              void sendOtp();
            }}
            style={styles.textButton}
          >
            <Text style={[styles.link, resendSeconds > 0 && { opacity: 0.55 }]}>
              {resendSeconds > 0 ? `Gửi lại sau ${resendSeconds}s` : "Gửi lại mã"}
            </Text>
          </Pressable>
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Quên mật khẩu"
      subtitle="Nhập email tài khoản StudentMart để nhận mã OTP đặt lại mật khẩu."
      onBack={onBack}
      backLabel="Quay lại đăng nhập"
    >
      {!!error && (
        <View style={styles.errorPanel} accessibilityRole="alert">
          <Text style={styles.error}>{error}</Text>
        </View>
      )}

      <AuthField
        label="Email tài khoản"
        placeholder="Nhập email đã đăng ký"
        value={email}
        editable={!busy}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => {
          void sendOtp();
        }}
      />

      <View style={{ marginTop: 4 }}>
        <AuthButton
          label={busy ? "Đang gửi mã…" : "Gửi mã xác thực"}
          loading={busy}
          onPress={() => {
            void sendOtp();
          }}
        />
      </View>
    </AuthLayout>
  );
}
