import {
  RegistrationError,
  type RegisterAccount,
  type RegisteredAccount,
  type RegistrationOtpApi,
  type RegistrationOtpChallengeInfo,
} from "../business/registration";

export type ApiRequest = (url: string, init?: RequestInit) => Promise<Response>;

function parseRegisteredAccount(response: Response, body: any): RegisteredAccount {
  const account = body?.account;
  const verificationStatus = account?.schoolVerification?.status;
  if (
    response.status !== 201 ||
    !account ||
    typeof account.id !== "string" ||
    typeof account.email !== "string" ||
    typeof account.displayName !== "string" ||
    account.role !== "MEMBER" ||
    (verificationStatus !== "UNVERIFIED" && verificationStatus !== "VERIFIED") ||
    body.session !== undefined
  ) {
    throw new RegistrationError("Chưa xác nhận được kết quả đăng ký. Vui lòng kiểm tra trước khi thử lại.");
  }
  return { id: account.id, email: account.email, displayName: account.displayName, role: account.role };
}

export function createRegistrationApi(origin: string, request: ApiRequest = fetch): RegisterAccount {
  return async input => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await request(`${origin}/api/v1/auth/register`, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: input.email, password: input.password, displayName: input.displayName }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (response.status === 409 && body?.error?.code === "EMAIL_ALREADY_EXISTS") {
        throw new RegistrationError("Email này đã được sử dụng. Hãy dùng email khác hoặc đăng nhập.", { email: "Email đã được sử dụng." });
      }
      if (response.status === 400 && body?.error?.code === "VALIDATION_ERROR") {
        const fields: Record<string, string> = {};
        for (const key of ["email", "password", "displayName"] as const) {
          if (typeof body.error.fields?.[key] === "string") fields[key] = "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.";
        }
        throw new RegistrationError("Vui lòng kiểm tra lại thông tin đăng ký.", fields);
      }
      if (response.status === 429) {
        const seconds = Number(response.headers.get("Retry-After"));
        const minutes = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds / 60) : 15;
        throw new RegistrationError(`Bạn đã thử quá nhiều lần. Thử lại sau khoảng ${minutes} phút.`);
      }
      if (!response.ok) throw new RegistrationError("Chưa thể tạo tài khoản lúc này. Vui lòng thử lại sau.");
      return parseRegisteredAccount(response, body);
    } catch (error) {
      if (error instanceof RegistrationError) throw error;
      throw new RegistrationError("Không kết nối được máy chủ. Kiểm tra mạng và thử lại. Nếu vừa gửi đăng ký, hãy kiểm tra tài khoản trước khi gửi lại.");
    } finally {
      clearTimeout(timeout);
    }
  };
}

export function createRegistrationOtpApi(origin: string, request: ApiRequest = fetch): RegistrationOtpApi {
  return {
    async requestChallenge(input): Promise<RegistrationOtpChallengeInfo> {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await request(`${origin}/api/v1/auth/register/challenges`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ email: input.email, password: input.password, displayName: input.displayName }),
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        const code = body?.error?.code;
        if (response.status === 409 && code === "EMAIL_ALREADY_EXISTS") {
          throw new RegistrationError("Email này đã được sử dụng. Hãy dùng email khác hoặc đăng nhập.", {
            email: "Email đã được sử dụng.",
          });
        }
        if (response.status === 400 && code === "VALIDATION_ERROR") {
          const fields: Record<string, string> = {};
          for (const key of ["email", "password", "displayName"] as const) {
            if (typeof body.error.fields?.[key] === "string") fields[key] = "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.";
          }
          throw new RegistrationError("Vui lòng kiểm tra lại thông tin đăng ký.", fields);
        }
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After"));
          const waitText = Number.isFinite(seconds) && seconds > 0
            ? seconds < 60 ? `${Math.ceil(seconds)} giây` : `${Math.ceil(seconds / 60)} phút`
            : "1 phút";
          throw new RegistrationError(`Vui lòng đợi ${waitText} trước khi yêu cầu gửi lại mã OTP.`);
        }
        if (response.status === 503 && code === "EMAIL_DELIVERY_FAILED") {
          throw new RegistrationError("Máy chủ chưa gửi được email xác thực. Vui lòng kiểm tra email và thử lại.");
        }
        if (!response.ok) {
          throw new RegistrationError("Chưa thể gửi mã xác thực lúc này. Vui lòng thử lại sau.");
        }
        const challenge = body?.challenge;
        if (
          response.status !== 201 ||
          !challenge ||
          typeof challenge.id !== "string" ||
          typeof challenge.maskedEmail !== "string" ||
          typeof challenge.expiresAt !== "string" ||
          typeof challenge.resendAvailableAt !== "string"
        ) {
          throw new RegistrationError("Phản hồi gửi mã OTP không hợp lệ. Vui lòng thử lại.");
        }
        return {
          id: challenge.id,
          maskedEmail: challenge.maskedEmail,
          expiresAt: challenge.expiresAt,
          resendAvailableAt: challenge.resendAvailableAt,
        };
      } catch (error) {
        if (error instanceof RegistrationError) throw error;
        throw new RegistrationError("Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
      } finally {
        clearTimeout(timeout);
      }
    },

    async verifyChallenge(challengeId: string, code: string): Promise<RegisteredAccount> {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await request(`${origin}/api/v1/auth/register/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ challengeId, code }),
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        const errorCode = body?.error?.code;
        if (response.status === 409 && errorCode === "EMAIL_ALREADY_EXISTS") {
          throw new RegistrationError("Email này đã được đăng ký trước đó. Vui lòng đăng nhập.");
        }
        if (response.status === 400 && errorCode === "OTP_INVALID") {
          throw new RegistrationError("Mã OTP chưa đúng. Vui lòng kiểm tra email và nhập lại 6 chữ số.");
        }
        if (response.status === 400 && errorCode === "OTP_EXPIRED") {
          throw new RegistrationError("Mã OTP đã hết hạn hoặc nhập sai quá số lần cho phép. Hãy bấm Gửi lại mã.");
        }
        if (response.status === 404) {
          throw new RegistrationError("Phiên xác thực không tồn tại. Hãy quay lại và gửi mã mới.");
        }
        if (!response.ok) {
          throw new RegistrationError("Chưa thể xác thực mã OTP lúc này. Vui lòng thử lại.");
        }
        return parseRegisteredAccount(response, body);
      } catch (error) {
        if (error instanceof RegistrationError) throw error;
        throw new RegistrationError("Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}
