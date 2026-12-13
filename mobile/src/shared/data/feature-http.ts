import { AuthError } from "../../features/auth/business/auth";
import type { AuthCoordinator } from "../../features/auth/business/auth-coordinator";

export function featureHttp(origin: string, auth: AuthCoordinator) {
  async function request(path: string, input?: unknown, token?: string, signal?: AbortSignal, extraHeaders: Record<string, string> = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 20000);
    try {
      const response = await fetch(`${origin}/api/v1${path}`, { method: input === undefined ? "GET" : "POST",
        signal: controller.signal, cache: "no-store", headers: { Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(input !== undefined ? { "Content-Type": "application/json" } : {}), ...extraHeaders },
        ...(input !== undefined ? { body: JSON.stringify(input) } : {}),
      });
      const value = await response.json().catch(() => null);
      if (!response.ok) {
        const code = response.status === 401 ? value?.error?.code === "SESSION_EXPIRED" ? "SESSION_EXPIRED" : "UNAUTHENTICATED"
          : response.status === 403 ? "FORBIDDEN" : value?.error?.code ?? "SERVICE_UNAVAILABLE";
        const messages: Record<string, string> = {
          UNAUTHENTICATED: "Vui lòng đăng nhập lại.", SESSION_EXPIRED: "Phiên đã hết hạn. Vui lòng đăng nhập lại.",
          FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.", INVALID_OTP: "Mã OTP không đúng, đã hết hạn hoặc đã sử dụng.",
          EMAIL_ALREADY_VERIFIED: "Email trường đã được liên kết với tài khoản khác.", VALIDATION_ERROR: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
          NOT_FOUND: "Nội dung không tồn tại hoặc bạn không có quyền truy cập.",
          RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng chờ rồi thử lại.", IDEMPOTENCY_CONFLICT: "Nội dung lần gửi đã thay đổi. Vui lòng tải lại hội thoại.",
        };
        throw new AuthError(code, messages[code] ?? "Dịch vụ chưa sẵn sàng. Vui lòng thử lại.", Number(response.headers.get("Retry-After")) || 0);
      }
      if (!value || typeof value !== "object") throw new AuthError("INVALID_RESPONSE", "Dữ liệu máy chủ chưa hợp lệ.");
      return value;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError("NETWORK_ERROR", "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
  }
  return { request, private: (path: string, input?: unknown, headers?: Record<string, string>) => auth.runPrivate((token, signal) => request(path, input, token, signal, headers)) };
}
