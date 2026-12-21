import { AuthError } from "../business/auth";
import type { AuthCoordinator } from "../business/auth-coordinator";

export type PasswordResetChallenge = {
  id: string;
  maskedEmail: string;
  expiresAt: string;
  resendAvailableAt: string;
};

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function mapError(status: number, body: unknown, fallback: string): AuthError {
  const err = isRecord(body) && isRecord(body.error) ? body.error : null;
  const code = typeof err?.code === "string" ? err.code : "";
  const retryAfter = typeof err?.retryAfter === "number" ? err.retryAfter : undefined;

  if (code === "NOT_FOUND") {
    return new AuthError("NOT_FOUND", "Không tìm thấy tài khoản với email này.");
  }
  if (code === "FORBIDDEN") {
    return new AuthError("FORBIDDEN", "Tài khoản hiện đang bị khóa, không thể đặt lại mật khẩu.");
  }
  if (code === "RATE_LIMITED") {
    return new AuthError(
      "RATE_LIMITED",
      retryAfter ? `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã.` : "Bạn gửi mã quá nhanh. Vui lòng thử lại sau.",
      retryAfter,
    );
  }
  if (code === "OTP_INVALID") {
    return new AuthError("OTP_INVALID", "Mã OTP chưa đúng. Kiểm tra lại email và nhập đủ 6 chữ số.");
  }
  if (code === "OTP_EXPIRED") {
    return new AuthError("OTP_EXPIRED", "Mã OTP đã hết hạn hoặc vượt quá số lần thử. Hãy gửi lại mã mới.");
  }
  if (code === "EMAIL_DELIVERY_FAILED") {
    return new AuthError("EMAIL_DELIVERY_FAILED", "Máy chủ chưa gửi được email OTP. Vui lòng thử lại sau.");
  }
  if (code === "INVALID_CREDENTIALS") {
    return new AuthError("INVALID_CREDENTIALS", "Mật khẩu hiện tại không chính xác.");
  }
  if (code === "PASSWORD_UNCHANGED") {
    return new AuthError("PASSWORD_UNCHANGED", "Mật khẩu mới phải khác mật khẩu hiện tại.");
  }
  if (status === 401) {
    return new AuthError("UNAUTHENTICATED", "Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.");
  }
  if (status === 400) {
    return new AuthError("VALIDATION_ERROR", "Thông tin chưa hợp lệ. Mật khẩu cần từ 8 đến 128 ký tự.");
  }
  return new AuthError("SERVICE_UNAVAILABLE", fallback);
}

export function createPasswordApi(origin: string, auth: AuthCoordinator, request: typeof fetch = fetch) {
  const base = origin.replace(/\/+$/, "");

  async function postPublic(path: string, payload: unknown, fallback: string) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await request(`${base}/api/v1${path}`, {
        method: "POST",
        cache: "no-store",
        signal: controller.signal,
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw mapError(response.status, body, fallback);
      return body;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(
        controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR",
        controller.signal.aborted
          ? "Kết nối quá thời gian. Kiểm tra mạng rồi thử lại."
          : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async requestResetChallenge(email: string): Promise<PasswordResetChallenge> {
      const body = await postPublic(
        "/auth/password-reset/challenges",
        { email: email.trim().toLowerCase() },
        "Chưa gửi được mã đặt lại mật khẩu. Vui lòng thử lại.",
      );
      const c = isRecord(body) && isRecord(body.challenge) ? body.challenge : null;
      if (
        !c ||
        typeof c.id !== "string" ||
        typeof c.maskedEmail !== "string" ||
        typeof c.expiresAt !== "string" ||
        typeof c.resendAvailableAt !== "string"
      ) {
        throw new AuthError("INVALID_RESPONSE", "Phản hồi máy chủ không hợp lệ.");
      }
      return {
        id: c.id,
        maskedEmail: c.maskedEmail,
        expiresAt: c.expiresAt,
        resendAvailableAt: c.resendAvailableAt,
      };
    },

    async confirmReset(challengeId: string, code: string, newPassword: string): Promise<void> {
      await postPublic(
        "/auth/password-reset/confirm",
        { challengeId, code: code.trim(), newPassword },
        "Chưa đặt lại được mật khẩu. Vui lòng thử lại.",
      );
    },

    changePassword(currentPassword: string, newPassword: string): Promise<void> {
      return auth.runPrivate(async (token, signal) => {
        const controller = new AbortController();
        const abort = () => controller.abort();
        if (signal.aborted) abort();
        else signal.addEventListener("abort", abort, { once: true });
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const response = await request(`${base}/api/v1/auth/change-password`, {
            method: "POST",
            cache: "no-store",
            signal: controller.signal,
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ currentPassword, newPassword }),
          });
          const body: unknown = await response.json().catch(() => null);
          if (!response.ok) {
            throw mapError(response.status, body, "Chưa đổi được mật khẩu. Vui lòng thử lại.");
          }
        } catch (error) {
          if (error instanceof AuthError) throw error;
          throw new AuthError(
            controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR",
            controller.signal.aborted
              ? "Kết nối quá thời gian. Kiểm tra mạng rồi thử lại."
              : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
          );
        } finally {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
        }
      });
    },
  };
}

export type PasswordApi = ReturnType<typeof createPasswordApi>;
