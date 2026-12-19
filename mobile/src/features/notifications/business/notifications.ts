import { AuthError } from "../../auth/business/auth";

export type NotificationCategory = "MESSAGE" | "LISTING" | "ACCOUNT";
export type AppNotification = {
  id: string;
  type: string;
  category: NotificationCategory;
  read: boolean;
  readAt: string | null;
  createdAt: string;
  conversationId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  listingId: string | null;
  listingTitle: string | null;
  thumbnailUrl: string | null;
};
export type NotificationPage = { items: AppNotification[]; nextCursor: string | null };
export interface NotificationsRepository {
  list(cursor: string | null): Promise<NotificationPage>;
  markRead(id: string): Promise<AppNotification>;
}
export type NotificationState = {
  status: "idle" | "loading" | "ready" | "error";
  items: AppNotification[];
  nextCursor: string | null;
  refreshing: boolean;
  loadingMore: boolean;
  loadError: string | null;
  pageError: string | null;
  pending: Readonly<Record<string, boolean>>;
  actionErrors: Readonly<Record<string, string>>;
};

function safeMessage(error: unknown, fallback: string) {
  return error instanceof AuthError ? error.message : fallback;
}

export function formatNotificationTime(value: string, now = Date.now()) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "Thời gian không xác định";
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(time).toLocaleDateString("vi-VN", { day: "numeric", month: "short", year: "numeric" });
}

export function createNotificationsModel(repository: NotificationsRepository) {
  let state: NotificationState = {
    status: "idle", items: [], nextCursor: null, refreshing: false, loadingMore: false,
    loadError: null, pageError: null, pending: {}, actionErrors: {},
  };
  let generation = 0;
  let disposed = false;
  const listeners = new Set<() => void>();
  const update = (next: Partial<NotificationState>) => {
    if (disposed) return;
    state = { ...state, ...next };
    listeners.forEach(listener => listener());
  };

  async function load(refresh = false) {
    if (disposed || state.status === "loading" || state.refreshing) return;
    const attempt = ++generation;
    const hasItems = state.items.length > 0;
    update({
      status: hasItems ? state.status : "loading",
      refreshing: refresh && hasItems,
      loadError: null,
      pageError: null,
      loadingMore: false,
      ...(!hasItems ? { nextCursor: null } : {}),
    });
    try {
      const page = await repository.list(null);
      if (disposed || attempt !== generation) return;
      const seen = new Set<string>();
      const items = page.items.filter(item => !seen.has(item.id) && !!seen.add(item.id));
      update({ status: "ready", items, nextCursor: page.nextCursor, loadError: null });
    } catch (error) {
      if (disposed || attempt !== generation) return;
      const message = safeMessage(error, "Chưa tải được thông báo. Kiểm tra kết nối rồi thử lại.");
      update(hasItems
        ? { status: "ready", loadError: message }
        : { status: "error", loadError: message });
    } finally {
      if (!disposed && attempt === generation) update({ refreshing: false });
    }
  }

  async function loadMore() {
    if (disposed || state.loadingMore || state.status !== "ready" || !state.nextCursor) return;
    const attempt = generation;
    const cursor = state.nextCursor;
    update({ loadingMore: true, pageError: null });
    try {
      const page = await repository.list(cursor);
      if (disposed || attempt !== generation) return;
      const seen = new Set(state.items.map(item => item.id));
      const additions = page.items.filter(item => !seen.has(item.id) && !!seen.add(item.id));
      update({ items: [...state.items, ...additions], nextCursor: page.nextCursor === cursor ? null : page.nextCursor });
    } catch (error) {
      if (!disposed && attempt === generation) {
        if (error instanceof AuthError && error.code === "INVALID_CURSOR") {
          update({ nextCursor: null, pageError: "Danh sách đã thay đổi. Đang tải lại từ đầu." });
          void load(true);
        } else update({ pageError: safeMessage(error, "Chưa tải được trang tiếp theo.") });
      }
    } finally {
      if (!disposed && attempt === generation) update({ loadingMore: false });
    }
  }

  async function markRead(id: string) {
    const current = state.items.find(item => item.id === id);
    if (!current) throw new AuthError("NOT_FOUND", "Thông báo không còn trong danh sách. Hãy tải lại.");
    if (current.read) return current;
    if (state.pending[id]) throw new AuthError("BUSY", "Đang cập nhật thông báo.");
    update({ pending: { ...state.pending, [id]: true }, actionErrors: { ...state.actionErrors, [id]: "" } });
    try {
      const confirmed = await repository.markRead(id);
      if (confirmed.id !== id || !confirmed.read || !confirmed.readAt) {
        throw new AuthError("INVALID_RESPONSE", "Máy chủ chưa xác nhận đã đọc thông báo. Thử lại.");
      }
      const items = state.items.map(item => item.id === id ? confirmed : item);
      update({ items });
      return confirmed;
    } catch (error) {
      const message = safeMessage(error, "Chưa cập nhật được thông báo. Thử lại.");
      update({ actionErrors: { ...state.actionErrors, [id]: message } });
      throw error;
    } finally {
      const pending = { ...state.pending };
      delete pending[id];
      update({ pending });
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load: () => load(false),
    refresh: () => load(true),
    loadMore,
    markRead,
    dispose() { disposed = true; generation++; listeners.clear(); state = { ...state, items: [], nextCursor: null, pending: {}, actionErrors: {} }; },
  };
}

export type NotificationsModel = ReturnType<typeof createNotificationsModel>;
