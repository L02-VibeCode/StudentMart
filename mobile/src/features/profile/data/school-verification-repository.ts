import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import {
  parseSchoolLookup,
  type SchoolVerification,
  type SchoolVerificationChallenge,
  type SchoolVerificationRepository,
  type SchoolVerificationStatus,
} from "../business/school-verification";

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Vui lòng đăng nhập lại.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  FORBIDDEN: "Tài khoản không được phép thực hiện thao tác này.",
  VALIDATION_ERROR: "Thông tin chưa hợp lệ. Kiểm tra lại email hoặc mã OTP.",
  UNSUPPORTED_SCHOOL_DOMAIN:
    "Tên miền email này chưa được hỗ trợ. Dùng email do trường cấp, ví dụ: mssv@gm.uit.edu.vn.",
  ALREADY_VERIFIED: "Email này đã được xác thực cho tài khoản của bạn.",
  SCHOOL_EMAIL_IN_USE: "Email trường này đã được xác thực cho tài khoản khác.",
  OTP_INVALID: "Mã xác thực không đúng. Kiểm tra lại 6 chữ số và thử lại.",
  OTP_EXPIRED: "Mã xác thực đã hết hiệu lực hoặc quá số lần thử. Hãy yêu cầu mã mới.",
  EMAIL_DELIVERY_FAILED: "Máy chủ chưa gửi được email xác thực. Vui lòng thử lại sau.",
  RATE_LIMITED: "Bạn yêu cầu quá nhiều lần. Vui lòng chờ hết thời gian đếm ngược rồi thử lại.",
  NOT_FOUND: "Không tìm thấy phiên xác thực. Hãy gửi lại mã mới.",
};

function parseChallenge(value: unknown): SchoolVerificationChallenge {
  if (!value || typeof value !== "object") {
    throw new AuthError("INVALID_RESPONSE", "Phản hồi xác thực chưa hợp lệ.");
  }
  const o = value as Record<string, unknown>;
  if (
    typeof o.id !== "string" ||
    typeof o.maskedEmail !== "string" ||
    typeof o.expiresAt !== "string" ||
    typeof o.resendAvailableAt !== "string" ||
    typeof o.attemptsRemaining !== "number"
  ) {
    throw new AuthError("INVALID_RESPONSE", "Phản hồi mã xác thực chưa hợp lệ.");
  }
  return {
    id: o.id,
    maskedEmail: o.maskedEmail,
    expiresAt: o.expiresAt,
    resendAvailableAt: o.resendAvailableAt,
    attemptsRemaining: o.attemptsRemaining,
  };
}

function parseVerification(value: unknown): SchoolVerification {
  if (!value || typeof value !== "object") {
    throw new AuthError("INVALID_RESPONSE", "Dữ liệu trạng thái xác thực chưa hợp lệ.");
  }
  const o = value as Record<string, unknown>;
  if (o.status !== "VERIFIED" && o.status !== "UNVERIFIED") {
    throw new AuthError("INVALID_RESPONSE", "Trạng thái xác thực chưa hợp lệ.");
  }
  const school = o.school === null ? null : parseSchoolLookup(o.school);
  const verifiedAt = typeof o.verifiedAt === "string" ? o.verifiedAt : null;
  if (o.status === "VERIFIED" && (!school || !verifiedAt)) {
    throw new AuthError("INVALID_RESPONSE", "Thiếu thông tin trường đã xác thực.");
  }
  return { status: o.status, school, verifiedAt };
}

export function createSchoolVerificationRepository(
  origin: string,
  auth: AuthCoordinator,
  fetcher: typeof fetch = fetch,
): SchoolVerificationRepository {
  async function request(path: string, body?: unknown) {
    return auth.runPrivate(async (token, signal) => {
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 20000);
      try {
        const response = await fetcher(`${origin}/api/v1/me/school-verification${path}`, {
          method: body === undefined ? "GET" : "POST",
          signal: controller.signal,
          cache: "no-store",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const code =
            response.status === 401
              ? payload?.error?.code === "SESSION_EXPIRED"
                ? "SESSION_EXPIRED"
                : "UNAUTHENTICATED"
              : response.status === 403
                ? "FORBIDDEN"
                : typeof payload?.error?.code === "string"
                  ? payload.error.code
                  : "SERVICE_UNAVAILABLE";
          const retryAfter = Number(response.headers.get("Retry-After")) || 0;
          throw new AuthError(
            code,
            ERROR_MESSAGES[code] ?? "Dịch vụ xác thực tạm thời chưa sẵn sàng. Vui lòng thử lại.",
            retryAfter,
          );
        }
        if (!payload || typeof payload !== "object") {
          throw new AuthError("INVALID_RESPONSE", "Dữ liệu máy chủ chưa hợp lệ.");
        }
        return payload as Record<string, unknown>;
      } catch (error) {
        if (error instanceof AuthError) throw error;
        throw new AuthError("NETWORK_ERROR", "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
    });
  }

  return {
    async status(): Promise<SchoolVerificationStatus> {
      const data = await request("");
      const v = data.verification as Record<string, unknown> | undefined;
      const base = parseVerification(v);
      const pendingChallenge =
        v && v.pendingChallenge !== null && v.pendingChallenge !== undefined
          ? parseChallenge(v.pendingChallenge)
          : null;
      return { ...base, pendingChallenge };
    },
    async requestChallenge(email: string): Promise<SchoolVerificationChallenge> {
      const data = await request("/challenges", { email });
      return parseChallenge(data.challenge);
    },
    async verify(challengeId: string, code: string): Promise<SchoolVerification> {
      const data = await request("/verify", { challengeId, code });
      return parseVerification(data.schoolVerification);
    },
  };
}
