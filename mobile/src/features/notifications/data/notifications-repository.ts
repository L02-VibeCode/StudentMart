import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import type {
  AppNotification,
  NotificationCategory,
  NotificationPage,
  NotificationPreferences,
  NotificationsRepository,
  UnreadNotificationCounts,
} from "../business/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isDate = (value: unknown): value is string => typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  && Number.isFinite(Date.parse(value));
const category = (value: unknown): value is NotificationCategory => value === "MESSAGE" || value === "LISTING" || value === "ACCOUNT";
function safeUri(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try { return new URL(value).protocol === "https:" ? value : null; } catch { return null; }
}
function invalid(): never { throw new AuthError("INVALID_RESPONSE", "Chưa đọc được dữ liệu thông báo. Tải lại để thử lần nữa."); }

export function parseNotification(value: unknown): AppNotification {
  if (!isRecord(value) || typeof value.id !== "string" || !UUID.test(value.id)
    || typeof value.type !== "string" || !value.type.trim() || !category(value.category)
    || typeof value.read !== "boolean" || !(value.readAt === null || isDate(value.readAt))
    || value.read !== (value.readAt !== null) || !isDate(value.createdAt)) invalid();
  const conversation = isRecord(value.conversation) ? value.conversation : null;
  const actor = isRecord(value.actor) ? value.actor : null;
  const listing = isRecord(value.listing) ? value.listing : null;
  const conversationId = conversation && typeof conversation.id === "string" && UUID.test(conversation.id)
    ? conversation.id.toLowerCase() : null;
  const listingId = listing && typeof listing.id === "string" && UUID.test(listing.id) ? listing.id.toLowerCase() : null;
  return {
    id: value.id.toLowerCase(), type: value.type, category: value.category,
    read: value.read, readAt: value.readAt as string | null, createdAt: value.createdAt,
    conversationId,
    actorName: actor && typeof actor.displayName === "string" && actor.displayName.trim() ? actor.displayName.trim() : null,
    actorAvatarUrl: safeUri(actor?.avatarUrl),
    listingId,
    listingTitle: listing && typeof listing.title === "string" && listing.title.trim() ? listing.title.trim() : null,
    thumbnailUrl: safeUri(listing?.thumbnailUrl),
    ...(typeof value.title === "string" && value.title.trim() ? { title: value.title.trim() } : {}),
    ...(typeof value.body === "string" && value.body.trim() ? { body: value.body.trim() } : {}),
  };
}

export function parseNotificationPage(value: unknown): NotificationPage {
  if (!isRecord(value) || !Array.isArray(value.items)
    || !(value.nextCursor === null || typeof value.nextCursor === "string")) invalid();
  return { items: value.items.map(parseNotification), nextCursor: value.nextCursor };
}

function responseError(status: number, body: unknown): AuthError {
  const code = isRecord(body) && isRecord(body.error) && typeof body.error.code === "string" ? body.error.code : "";
  if (status === 401) return new AuthError(code === "SESSION_EXPIRED" ? code : "UNAUTHENTICATED", "Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.");
  if (status === 403) return new AuthError("FORBIDDEN", "Tài khoản hiện không được phép truy cập thông báo.");
  if (status === 404) return new AuthError("NOT_FOUND", "Thông báo không còn khả dụng hoặc bạn không có quyền xem.");
  if (status === 400) return new AuthError(code === "INVALID_CURSOR" ? code : "VALIDATION_ERROR", "Yêu cầu thông báo không hợp lệ. Tải lại danh sách để thử lại.");
  if (status === 429) return new AuthError("RATE_LIMITED", "Bạn thao tác quá nhanh. Vui lòng thử lại sau.");
  return new AuthError("SERVICE_UNAVAILABLE", "Dịch vụ thông báo tạm thời chưa sẵn sàng. Vui lòng thử lại.");
}

export function parseUnreadCounts(value: unknown): UnreadNotificationCounts {
  if (!isRecord(value) || typeof value.total !== "number" || !Number.isInteger(value.total) || value.total < 0
    || !isRecord(value.byCategory)) invalid();
  const c = value.byCategory;
  if (typeof c.MESSAGE !== "number" || typeof c.LISTING !== "number" || typeof c.ACCOUNT !== "number"
    || c.MESSAGE < 0 || c.LISTING < 0 || c.ACCOUNT < 0) invalid();
  return { total: value.total, byCategory: { MESSAGE: c.MESSAGE, LISTING: c.LISTING, ACCOUNT: c.ACCOUNT } };
}

export function parseNotificationPreferences(value: unknown): NotificationPreferences {
  const source = isRecord(value) && isRecord(value.preferences) ? value.preferences : value;
  if (!isRecord(source)
    || typeof source.messages !== "boolean"
    || typeof source.listings !== "boolean"
    || typeof source.account !== "boolean") invalid();
  return { messages: source.messages, listings: source.listings, account: source.account };
}

export function createNotificationsRepository(origin: string, auth: AuthCoordinator, request: typeof fetch = fetch): NotificationsRepository {
  const base = origin.replace(/\/+$/, "");
  async function send(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", token: string, signal: AbortSignal, payload?: unknown) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await request(`${base}/api/v1${path}`, {
        method, cache: "no-store", signal: controller.signal,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(payload !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw responseError(response.status, body);
      if (response.status !== 200) invalid();
      return body;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR",
        controller.signal.aborted ? "Kết nối quá thời gian. Kiểm tra mạng rồi thử lại." : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }
  return {
    list(cursor) {
      const params = new URLSearchParams({ limit: "20" });
      if (cursor) params.set("cursor", cursor);
      return auth.runPrivate(async (token, signal) => parseNotificationPage(await send(`/notifications?${params.toString()}`, "GET", token, signal)));
    },
    unreadCount() {
      return auth.runPrivate(async (token, signal) => parseUnreadCounts(await send("/notifications/unread-count", "GET", token, signal)));
    },
    markRead(id) {
      if (!UUID.test(id)) return Promise.reject(new AuthError("INVALID_RESPONSE", "Liên kết thông báo không hợp lệ."));
      return auth.runPrivate(async (token, signal) => {
        const body = await send(`/notifications/${encodeURIComponent(id)}/read`, "POST", token, signal);
        if (!isRecord(body) || !("notification" in body)) invalid();
        return parseNotification(body.notification);
      });
    },
    readAll(cat) {
      return auth.runPrivate(async (token, signal) => {
        const body = await send("/notifications/read-all", "POST", token, signal, cat ? { category: cat } : {});
        if (!isRecord(body) || typeof body.updated !== "number" || body.updated < 0) invalid();
        return { updated: body.updated };
      });
    },
    getPreferences() {
      return auth.runPrivate(async (token, signal) =>
        parseNotificationPreferences(await send("/notifications/preferences", "GET", token, signal)));
    },
    updatePreferences(patch) {
      return auth.runPrivate(async (token, signal) =>
        parseNotificationPreferences(await send("/notifications/preferences", "PATCH", token, signal, patch)));
    },
    registerPushToken(pushToken, platform) {
      return auth.runPrivate(async (token, signal) => {
        await send("/notifications/push-tokens", "POST", token, signal, { token: pushToken, platform });
      });
    },
    unregisterPushToken(pushToken) {
      return auth.runPrivate(async (token, signal) => {
        await send("/notifications/push-tokens", "DELETE", token, signal, { token: pushToken });
      });
    },
  };
}
