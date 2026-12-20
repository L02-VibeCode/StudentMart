import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import type { RegisterAccount, RegistrationOtpApi } from "../business/registration";
import { createRegistrationModel } from "./registration-model";
import { AuthButton, AuthField, AuthLayout, styles } from "./auth-components";

export function RegisterScreen({
  register,
  otpApi,
  onRegistered,
  onLogin,
  onBack,
}: {
  register: RegisterAccount;
  otpApi?: RegistrationOtpApi;
  onRegistered: (email: string) => void;
  onLogin: () => void;
  onBack?: () => void;
}) {
  const [model] = useState(() => createRegistrationModel(register, onRegistered, otpApi));
  const { step, form, fields, submitting, resending, message, notice, challenge, otpCode, otpError } =
    useSyncExternalStore(model.subscribe, model.getSnapshot);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    model.activate();
    return () => model.dispose();
  }, [model]);

  useEffect(() => {
    if (step !== "otp" || !challenge) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step, challenge]);

  if (step === "otp" && challenge) {
    const resendWaitSec = Math.max(0, Math.ceil((Date.parse(challenge.resendAvailableAt) - now) / 1000));
    const expireWaitSec = Math.max(0, Math.ceil((Date.parse(challenge.expiresAt) - now) / 1000));
    const mins = Math.floor(expireWaitSec / 60);
    const secs = String(expireWaitSec % 60).padStart(2, "0");

    return (
      <AuthLayout
        title="Xác thực email đăng ký"
        subtitle={`Nhập mã OTP gồm 6 chữ số đã gửi tới ${challenge.maskedEmail} để hoàn tất tạo tài khoản.`}
        onBack={model.backToForm}
        backLabel="Quay lại sửa thông tin đăng ký"
      >
        {!!notice && !message && (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}
        {!!message && (
          <View style={styles.errorPanel} accessibilityRole="alert">
            <Text style={styles.error}>{message}</Text>
          </View>
        )}
        <AuthField
          label="Mã xác thực (6 chữ số)"
          placeholder="Nhập 6 chữ số"
          value={otpCode}
          error={otpError}
          helper={
            expireWaitSec > 0
              ? `Mã có hiệu lực trong ${mins}:${secs}. Kiểm tra cả hộp thư Spam nếu chưa thấy email.`
              : "Mã đã hết hạn. Hãy bấm Gửi lại mã để nhận mã mới."
          }
          onChangeText={model.setOtpCode}
          editable={!submitting && !resending}
          keyboardType="number-pad"
          maxLength={6}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          returnKeyType="done"
          onSubmitEditing={() => {
            void model.verifyOtp();
          }}
        />
        <View style={{ marginTop: 6, gap: 10 }}>
          <AuthButton
            label={submitting ? "Đang xác thực…" : "Xác nhận & Tạo tài khoản"}
            loading={submitting}
            disabled={resending}
            onPress={() => {
              void model.verifyOtp();
            }}
          />
          <AuthButton
            variant="secondary"
            label={
              resending
                ? "Đang gửi lại mã…"
                : resendWaitSec > 0
                  ? `Gửi lại mã sau ${resendWaitSec}s`
                  : "Gửi lại mã OTP"
            }
            loading={resending}
            disabled={submitting || resendWaitSec > 0}
            onPress={() => {
              void model.resendOtp();
            }}
          />
        </View>
        <View style={styles.footer}>
          <Pressable
            onPress={model.backToForm}
            disabled={submitting || resending}
            accessibilityRole="button"
            style={styles.textButton}
          >
            <Text style={styles.link}>Quay lại sửa thông tin đăng ký</Text>
          </Pressable>
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Tạo tài khoản StudentMart"
      subtitle="Tham gia cộng đồng mua bán đồ cũ dành cho sinh viên."
      onBack={onBack}
    >
      {!!message && (
        <View style={styles.errorPanel} accessibilityRole="alert">
          <Text style={styles.error}>{message}</Text>
        </View>
      )}
      <AuthField
        label="Họ và tên"
        placeholder="Nhập họ và tên"
        value={form.displayName}
        error={fields.displayName}
        onChangeText={value => model.setField("displayName", value)}
        editable={!submitting}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
      />
      <AuthField
        label="Email"
        placeholder="Nhập email của bạn"
        value={form.email}
        error={fields.email}
        helper="Mã OTP xác thực đăng ký sẽ được gửi đến email này."
        onChangeText={value => model.setField("email", value)}
        editable={!submitting}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
      />
      <AuthField
        label="Mật khẩu"
        placeholder="Tạo mật khẩu"
        password
        value={form.password}
        error={fields.password}
        helper="Từ 8 đến 128 ký tự"
        onChangeText={value => model.setField("password", value)}
        editable={!submitting}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <AuthField
        label="Xác nhận mật khẩu"
        placeholder="Nhập lại mật khẩu"
        password
        value={form.confirmPassword}
        error={fields.confirmPassword}
        onChangeText={value => model.setField("confirmPassword", value)}
        editable={!submitting}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => {
          void model.submit();
        }}
      />
      <View style={{ marginTop: 6 }}>
        <AuthButton
          label={submitting ? (otpApi ? "Đang gửi mã OTP…" : "Đang tạo tài khoản…") : "Tạo tài khoản"}
          loading={submitting}
          onPress={() => {
            void model.submit();
          }}
        />
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>Đã có tài khoản?</Text>
        <Pressable
          onPress={onLogin}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting }}
          style={styles.textButton}
        >
          <Text style={styles.link}>Đăng nhập</Text>
        </Pressable>
      </View>
    </AuthLayout>
  );
}
