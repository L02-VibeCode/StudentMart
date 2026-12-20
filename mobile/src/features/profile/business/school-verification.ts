import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";

export type SchoolLookup = {
  id: string;
  code: string;
  name: string;
};

export type SchoolVerification = {
  status: "VERIFIED" | "UNVERIFIED";
  school: SchoolLookup | null;
  verifiedAt: string | null;
};

export type SchoolVerificationChallenge = {
  id: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
  attemptsRemaining: number;
};

export type SchoolVerificationStatus = SchoolVerification & {
  pendingChallenge: SchoolVerificationChallenge | null;
};

export interface SchoolVerificationRepository {
  status(): Promise<SchoolVerificationStatus>;
  requestChallenge(email: string): Promise<SchoolVerificationChallenge>;
  verify(challengeId: string, code: string): Promise<SchoolVerification>;
}

export type SchoolVerificationStep = "email" | "otp" | "success";

export type SchoolVerificationState = {
  loadStatus: "idle" | "loading" | "ready" | "error";
  step: SchoolVerificationStep;
  verification: SchoolVerification;
  challenge: SchoolVerificationChallenge | null;
  email: string;
  otp: string;
  busy: boolean;
  errorCode: string | null;
  errorMessage: string;
  retryUntil: number;
};

const EMPTY_VERIFICATION: SchoolVerification = { status: "UNVERIFIED", school: null, verifiedAt: null };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createSchoolVerificationModel(
  repository: SchoolVerificationRepository,
  auth: AuthCoordinator,
  onVerified?: (verification: SchoolVerification) => void,
  now: () => number = Date.now,
) {
  let state: SchoolVerificationState = {
    loadStatus: "idle",
    step: "email",
    verification: EMPTY_VERIFICATION,
    challenge: null,
    email: "",
    otp: "",
    busy: false,
    errorCode: null,
    errorMessage: "",
    retryUntil: 0,
  };
  let generation = 0;
  let owner = auth.getSnapshot();
  const listeners = new Set<() => void>();

  const update = (next: Partial<SchoolVerificationState>) => {
    state = { ...state, ...next };
    listeners.forEach(l => l());
  };

  function reset() {
    generation++;
    state = {
      loadStatus: "idle",
      step: "email",
      verification: EMPTY_VERIFICATION,
      challenge: null,
      email: "",
      otp: "",
      busy: false,
      errorCode: null,
      errorMessage: "",
      retryUntil: 0,
    };
    listeners.forEach(l => l());
  }

  const unsubscribe = auth.subscribe(() => {
    const next = auth.getSnapshot();
    if (
      next.epoch !== owner.epoch ||
      next.account?.id !== owner.account?.id ||
      next.status !== "authenticated"
    ) {
      reset();
    }
    owner = next;
  });

  const isCurrent = (attempt: number) =>
    generation === attempt && auth.getSnapshot().status === "authenticated";

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset,
    setEmail(email: string) {
      update({ email, errorCode: null, errorMessage: "" });
    },
    setOtp(raw: string) {
      update({ otp: raw.replace(/\D/g, "").slice(0, 6), errorCode: null, errorMessage: "" });
    },
    startChangeEmail() {
      update({ step: "email", otp: "", errorCode: null, errorMessage: "" });
    },
    async load() {
      if (state.busy) return;
      const attempt = ++generation;
      update({ loadStatus: "loading", errorCode: null, errorMessage: "" });
      try {
        const result = await repository.status();
        if (!isCurrent(attempt)) return;
        const verification: SchoolVerification = {
          status: result.status,
          school: result.school,
          verifiedAt: result.verifiedAt,
        };
        const step: SchoolVerificationStep =
          result.status === "VERIFIED"
            ? "success"
            : result.pendingChallenge
              ? "otp"
              : "email";
        update({
          loadStatus: "ready",
          verification,
          challenge: result.pendingChallenge,
          step,
          otp: "",
          errorCode: null,
          errorMessage: "",
        });
      } catch (error) {
        if (!isCurrent(attempt)) return;
        update({
          loadStatus: "error",
          errorCode: error instanceof AuthError ? error.code : "UNAVAILABLE",
          errorMessage:
            error instanceof AuthError
              ? error.message
              : "Chưa tải được trạng thái xác thực email trường. Vui lòng thử lại.",
        });
      }
    },
    async requestChallenge(overrideEmail?: string) {
      if (state.busy) return false;
      const targetEmail = (overrideEmail ?? state.email).trim().toLowerCase();
      if (!EMAIL_PATTERN.test(targetEmail) || targetEmail.length > 254) {
        update({
          errorCode: "INVALID_EMAIL",
          errorMessage:
            "Email chưa đúng định dạng. Nhập đầy đủ tên và tên miền, ví dụ: mssv@gm.uit.edu.vn",
        });
        return false;
      }
      const attempt = ++generation;
      update({ busy: true, email: targetEmail, errorCode: null, errorMessage: "" });
      try {
        const challenge = await repository.requestChallenge(targetEmail);
        if (!isCurrent(attempt)) return false;
        const resendAt = Date.parse(challenge.resendAvailableAt);
        update({
          busy: false,
          loadStatus: "ready",
          challenge,
          step: "otp",
          otp: "",
          errorCode: null,
          errorMessage: "",
          retryUntil: Number.isFinite(resendAt) ? resendAt : 0,
        });
        return true;
      } catch (error) {
        if (!isCurrent(attempt)) return false;
        const code = error instanceof AuthError ? error.code : "UNAVAILABLE";
        const retryUntil =
          error instanceof AuthError && error.retryAfter > 0
            ? now() + error.retryAfter * 1000
            : state.retryUntil;
        update({
          busy: false,
          errorCode: code,
          errorMessage:
            error instanceof AuthError
              ? error.message
              : "Chưa gửi được mã xác thực. Vui lòng thử lại.",
          retryUntil,
        });
        return false;
      }
    },
    async verifyOtp() {
      if (state.busy || !state.challenge) return false;
      const code = state.otp.trim();
      if (!/^\d{6}$/.test(code)) {
        update({
          errorCode: "OTP_INVALID",
          errorMessage: "Nhập đủ 6 chữ số của mã xác thực.",
        });
        return false;
      }
      const attempt = ++generation;
      const challengeId = state.challenge.id;
      update({ busy: true, errorCode: null, errorMessage: "" });
      try {
        const verified = await repository.verify(challengeId, code);
        if (!isCurrent(attempt)) return false;
        update({
          busy: false,
          loadStatus: "ready",
          verification: verified,
          challenge: null,
          step: "success",
          otp: "",
          errorCode: null,
          errorMessage: "",
        });
        onVerified?.(verified);
        return true;
      } catch (error) {
        if (!isCurrent(attempt)) return false;
        const errCode = error instanceof AuthError ? error.code : "UNAVAILABLE";
        const nextChallenge =
          errCode === "OTP_INVALID" && state.challenge
            ? {
                ...state.challenge,
                attemptsRemaining: Math.max(0, state.challenge.attemptsRemaining - 1),
              }
            : state.challenge;
        update({
          busy: false,
          challenge: nextChallenge,
          errorCode: errCode,
          errorMessage:
            error instanceof AuthError
              ? error.message
              : "Chưa xác thực được mã OTP. Vui lòng thử lại.",
        });
        return false;
      }
    },
    dispose() {
      reset();
      unsubscribe();
      listeners.clear();
    },
  };
}

export type SchoolVerificationModel = ReturnType<typeof createSchoolVerificationModel>;

export function parseSchoolLookup(value: unknown): SchoolLookup | null {
  if (!value || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  if (typeof o.id === "string" && typeof o.code === "string" && typeof o.name === "string") {
    return { id: o.id, code: o.code, name: o.name };
  }
  return null;
}
