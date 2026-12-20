import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import type {
  BlockedAccount,
  BlocksPage,
  ModerationRepository,
  ReportInput,
  ReportRecord,
} from "../business/moderation";

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Vui lòng đăng nhập lại.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  FORBIDDEN: "Tài khoản không được phép thực hiện thao tác này.",
  VALIDATION_ERROR: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
  NOT_FOUND: "Không tìm thấy mục tiêu hoặc bạn chưa có ngữ cảnh liên hệ với tài khoản này.",
  CANNOT_TARGET_SELF: "Bạn không thể báo cáo hoặc chặn chính mình.",
  REPORT_ALREADY_PENDING: "Bạn đã gửi báo cáo khác cho mục này và đang chờ xem xét.",
  INVALID_CURSOR: "Con trỏ phân trang không hợp lệ. Đang tải lại từ đầu.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng chờ rồi thử lại.",
};

function parseBlock(value: unknown): BlockedAccount {
  if (!value || typeof value !== "object") {
    throw new AuthError("INVALID_RESPONSE", "Dữ liệu tài khoản đã chặn chưa hợp lệ.");
  }
  const o = value as Record<string, unknown>;
  const acc = o.account as Record<string, unknown> | undefined;
  if (
    !acc ||
    typeof acc.id !== "string" ||
    typeof acc.displayName !== "string" ||
    (acc.avatarUrl !== null && typeof acc.avatarUrl !== "string") ||
    typeof o.blockedAt !== "string"
  ) {
    throw new AuthError("INVALID_RESPONSE", "Dữ liệu tài khoản đã chặn chưa hợp lệ.");
  }
  return {
    account: {
      id: acc.id,
      displayName: acc.displayName,
      avatarUrl: acc.avatarUrl,
    },
    blockedAt: o.blockedAt,
  };
}

function parseReport(value: unknown): ReportRecord {
  if (!value || typeof value !== "object") {
    throw new AuthError("INVALID_RESPONSE", "Phản hồi báo cáo chưa hợp lệ.");
  }
  const o = value as Record<string, unknown>;
  if (
    typeof o.id !== "string" ||
    (o.targetType !== "LISTING" && o.targetType !== "ACCOUNT") ||
    typeof o.targetId !== "string" ||
    typeof o.reason !== "string" ||
    (o.description !== null && typeof o.description !== "string") ||
    typeof o.status !== "string" ||
    typeof o.createdAt !== "string"
  ) {
    throw new AuthError("INVALID_RESPONSE", "Phản hồi báo cáo chưa hợp lệ.");
  }
  return {
    id: o.id,
    targetType: o.targetType,
    targetId: o.targetId,
    reason: o.reason as ReportRecord["reason"],
    description: o.description,
    status: o.status,
    createdAt: o.createdAt,
  };
}

export function createModerationRepository(
  origin: string,
  auth: AuthCoordinator,
  fetcher: typeof fetch = fetch,
): ModerationRepository {
  async function request(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<Record<string, unknown> | null> {
    return auth.runPrivate(async (token, signal) => {
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 20000);
      try {
        const response = await fetcher(`${origin}/api/v1${path}`, {
          method,
          signal: controller.signal,
          cache: "no-store",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        if (response.status === 204) return null;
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
            ERROR_MESSAGES[code] ?? "Dịch vụ tạm thời chưa sẵn sàng. Vui lòng thử lại.",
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
    async report(input: ReportInput): Promise<ReportRecord> {
      const data = await request("POST", "/reports", {
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        ...(input.description ? { description: input.description } : {}),
      });
      return parseReport(data?.report);
    },
    async blocks(cursor?: string | null, limit = 20): Promise<BlocksPage> {
      const params = new URLSearchParams({ limit: String(limit) });
      if (cursor) params.set("cursor", cursor);
      const data = await request("GET", `/me/blocks?${params.toString()}`);
      if (!data || !Array.isArray(data.items) || (data.nextCursor !== null && typeof data.nextCursor !== "string")) {
        throw new AuthError("INVALID_RESPONSE", "Danh sách tài khoản đã chặn chưa hợp lệ.");
      }
      return {
        items: data.items.map(parseBlock),
        nextCursor: data.nextCursor,
      };
    },
    async block(accountId: string): Promise<BlockedAccount> {
      const data = await request("PUT", `/me/blocks/${encodeURIComponent(accountId)}`);
      return parseBlock(data?.block);
    },
    async unblock(accountId: string): Promise<void> {
      await request("DELETE", `/me/blocks/${encodeURIComponent(accountId)}`);
    },
  };
}
