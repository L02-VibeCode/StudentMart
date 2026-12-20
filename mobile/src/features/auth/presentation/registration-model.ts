import {
  emptyRegistrationForm,
  RegistrationError,
  validateRegistration,
  type FieldErrors,
  type RegisterAccount,
  type RegistrationForm,
  type RegistrationOtpApi,
  type RegistrationOtpChallengeInfo,
} from "../business/registration";

export type RegistrationState = {
  step: "form" | "otp";
  form: RegistrationForm;
  fields: FieldErrors;
  submitting: boolean;
  resending: boolean;
  message: string;
  notice: string;
  challenge: RegistrationOtpChallengeInfo | null;
  otpCode: string;
  otpError: string;
};

const initialState = (): RegistrationState => ({
  step: "form",
  form: { ...emptyRegistrationForm },
  fields: {},
  submitting: false,
  resending: false,
  message: "",
  notice: "",
  challenge: null,
  otpCode: "",
  otpError: "",
});

export function createRegistrationModel(
  register: RegisterAccount,
  onRegistered: (email: string) => void,
  otpApi?: RegistrationOtpApi,
) {
  let state: RegistrationState = initialState();
  let active = true;
  const listeners = new Set<() => void>();
  function update(next: Partial<RegistrationState>) {
    if (!active) return;
    state = { ...state, ...next };
    listeners.forEach(listener => listener());
  }
  return {
    getSnapshot: () => state,
    activate() { active = true; },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { active = false; state = initialState(); listeners.clear(); },
    setField(key: keyof RegistrationForm, value: string) {
      if (state.submitting) return;
      update({ form: { ...state.form, [key]: value }, fields: { ...state.fields, [key]: undefined }, message: "", notice: "" });
    },
    setOtpCode(value: string) {
      if (state.submitting) return;
      const digits = value.replace(/\D/g, "").slice(0, 6);
      update({ otpCode: digits, otpError: "", message: "" });
    },
    backToForm() {
      if (state.submitting || state.resending) return;
      update({ step: "form", otpCode: "", otpError: "", message: "", notice: "" });
    },
    async submit() {
      if (!active || state.submitting) return;
      const fields = validateRegistration(state.form);
      if (Object.keys(fields).length) { update({ fields, message: "Kiểm tra lại những thông tin bên dưới." }); return; }
      const { email, password, displayName } = state.form;
      const payload = { email: email.trim().toLowerCase(), password, displayName: displayName.trim() };
      update({ submitting: true, fields: {}, message: "", notice: "" });
      try {
        if (otpApi) {
          const challenge = await otpApi.requestChallenge(payload);
          if (!active) return;
          update({
            submitting: false,
            step: "otp",
            challenge,
            otpCode: "",
            otpError: "",
            message: "",
            notice: `Đã gửi mã xác thực 6 chữ số đến ${challenge.maskedEmail}.`,
          });
          return;
        }
        const account = await register(payload);
        if (!active) return;
        update({ form: { ...emptyRegistrationForm }, submitting: false });
        onRegistered(account.email);
      } catch (error) {
        update({
          submitting: false,
          message: error instanceof RegistrationError ? error.message : "Chưa thể đăng ký. Vui lòng thử lại.",
          fields: error instanceof RegistrationError ? error.fields : {},
        });
      }
    },
    async verifyOtp() {
      if (!active || state.submitting || !otpApi || !state.challenge) return;
      const code = state.otpCode.trim();
      if (!/^\d{6}$/.test(code)) {
        update({ otpError: "Nhập đủ 6 chữ số trong email xác thực." });
        return;
      }
      update({ submitting: true, otpError: "", message: "" });
      try {
        const account = await otpApi.verifyChallenge(state.challenge.id, code);
        if (!active) return;
        update(initialState());
        onRegistered(account.email);
      } catch (error) {
        update({
          submitting: false,
          message: error instanceof RegistrationError ? error.message : "Chưa thể xác thực mã OTP. Vui lòng thử lại.",
        });
      }
    },
    async resendOtp() {
      if (!active || state.submitting || state.resending || !otpApi) return;
      const { email, password, displayName } = state.form;
      update({ resending: true, message: "", otpError: "" });
      try {
        const challenge = await otpApi.requestChallenge({
          email: email.trim().toLowerCase(),
          password,
          displayName: displayName.trim(),
        });
        if (!active) return;
        update({
          resending: false,
          challenge,
          otpCode: "",
          otpError: "",
          notice: `Đã gửi lại mã xác thực mới đến ${challenge.maskedEmail}.`,
        });
      } catch (error) {
        update({
          resending: false,
          message: error instanceof RegistrationError ? error.message : "Chưa gửi lại được mã xác thực. Vui lòng thử lại.",
        });
      }
    },
  };
}
