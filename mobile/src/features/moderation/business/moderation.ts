import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";

export type ReportTargetType = "LISTING" | "ACCOUNT";
export type ReportReason =
  | "SCAM"
  | "PROHIBITED_ITEM"
  | "MISLEADING"
  | "INAPPROPRIATE"
  | "HARASSMENT"
  | "SPAM"
  | "OTHER";

export type ReportInput = {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description?: string | null;
};

export type ReportRecord = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description: string | null;
  status: string;
  createdAt: string;
};

export type BlockedAccount = {
  account: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
  };
  blockedAt: string;
};

export type BlocksPage = {
  items: BlockedAccount[];
  nextCursor: string | null;
};

export interface ModerationRepository {
  report(input: ReportInput): Promise<ReportRecord>;
  blocks(cursor?: string | null, limit?: number): Promise<BlocksPage>;
  block(accountId: string): Promise<BlockedAccount>;
  unblock(accountId: string): Promise<void>;
}

export type ModerationState = {
  blocksStatus: "idle" | "loading" | "ready" | "error";
  blocks: BlockedAccount[];
  nextCursor: string | null;
  refreshing: boolean;
  loadingMore: boolean;
  blocksError: string;
  pageError: string;
  pendingAccounts: Readonly<Record<string, boolean>>;
  actionError: string;
  reportBusy: boolean;
  reportError: string;
  lastReport: ReportRecord | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeError(error: unknown, fallback: string) {
  return error instanceof AuthError ? error.message : fallback;
}

export function createModerationModel(repository: ModerationRepository, auth: AuthCoordinator) {
  const empty = (): ModerationState => ({
    blocksStatus: "idle",
    blocks: [],
    nextCursor: null,
    refreshing: false,
    loadingMore: false,
    blocksError: "",
    pageError: "",
    pendingAccounts: {},
    actionError: "",
    reportBusy: false,
    reportError: "",
    lastReport: null,
  });

  let state: ModerationState = empty();
  let generation = 0;
  let owner = auth.getSnapshot();
  const listeners = new Set<() => void>();

  const update = (next: Partial<ModerationState>) => {
    state = { ...state, ...next };
    listeners.forEach(l => l());
  };

  function reset() {
    generation++;
    state = empty();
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

  async function loadBlocks(refresh = false) {
    if (state.blocksStatus === "loading" || state.refreshing) return;
    const attempt = ++generation;
    const hasItems = state.blocks.length > 0;
    update({
      blocksStatus: hasItems ? state.blocksStatus : "loading",
      refreshing: refresh && hasItems,
      blocksError: "",
      pageError: "",
      loadingMore: false,
      ...(!hasItems ? { nextCursor: null } : {}),
    });
    try {
      const page = await repository.blocks(null, 20);
      if (!isCurrent(attempt)) return;
      const seen = new Set<string>();
      const items = page.items.filter(
        item => !seen.has(item.account.id) && !!seen.add(item.account.id),
      );
      update({
        blocksStatus: "ready",
        blocks: items,
        nextCursor: page.nextCursor,
        blocksError: "",
      });
    } catch (error) {
      if (!isCurrent(attempt)) return;
      const message = safeError(error, "Chưa tải được danh sách tài khoản đã chặn.");
      update(
        hasItems
          ? { blocksStatus: "ready", blocksError: message }
          : { blocksStatus: "error", blocksError: message },
      );
    } finally {
      if (isCurrent(attempt)) update({ refreshing: false });
    }
  }

  async function loadMoreBlocks() {
    if (state.loadingMore || state.blocksStatus !== "ready" || !state.nextCursor) return;
    const attempt = generation;
    const cursor = state.nextCursor;
    update({ loadingMore: true, pageError: "" });
    try {
      const page = await repository.blocks(cursor, 20);
      if (!isCurrent(attempt)) return;
      const seen = new Set(state.blocks.map(b => b.account.id));
      const additions = page.items.filter(
        item => !seen.has(item.account.id) && !!seen.add(item.account.id),
      );
      update({
        blocks: [...state.blocks, ...additions],
        nextCursor: page.nextCursor === cursor ? null : page.nextCursor,
      });
    } catch (error) {
      if (!isCurrent(attempt)) return;
      if (error instanceof AuthError && error.code === "INVALID_CURSOR") {
        update({ nextCursor: null, pageError: "Danh sách đã thay đổi. Đang tải lại từ đầu." });
        void loadBlocks(true);
      } else {
        update({ pageError: safeError(error, "Chưa tải được thêm tài khoản đã chặn.") });
      }
    } finally {
      if (isCurrent(attempt)) update({ loadingMore: false });
    }
  }

  async function blockUser(accountId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(accountId)) {
      update({ actionError: "Mã tài khoản không hợp lệ." });
      return false;
    }
    if (state.pendingAccounts[accountId]) return false;
    const attempt = generation;
    update({
      pendingAccounts: { ...state.pendingAccounts, [accountId]: true },
      actionError: "",
    });
    try {
      const created = await repository.block(accountId);
      if (!isCurrent(attempt)) return false;
      const filtered = state.blocks.filter(b => b.account.id !== created.account.id);
      update({
        blocks: [created, ...filtered],
        blocksStatus: state.blocksStatus === "idle" ? "ready" : state.blocksStatus,
        actionError: "",
      });
      return true;
    } catch (error) {
      if (!isCurrent(attempt)) return false;
      update({ actionError: safeError(error, "Chưa chặn được người dùng này. Vui lòng thử lại.") });
      return false;
    } finally {
      if (isCurrent(attempt)) {
        const nextPending = { ...state.pendingAccounts };
        delete nextPending[accountId];
        update({ pendingAccounts: nextPending });
      }
    }
  }

  async function unblockUser(accountId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(accountId)) {
      update({ actionError: "Mã tài khoản không hợp lệ." });
      return false;
    }
    if (state.pendingAccounts[accountId]) return false;
    const attempt = generation;
    update({
      pendingAccounts: { ...state.pendingAccounts, [accountId]: true },
      actionError: "",
    });
    try {
      await repository.unblock(accountId);
      if (!isCurrent(attempt)) return false;
      update({
        blocks: state.blocks.filter(b => b.account.id !== accountId),
        actionError: "",
      });
      return true;
    } catch (error) {
      if (!isCurrent(attempt)) return false;
      update({
        actionError: safeError(error, "Chưa bỏ chặn được người dùng này. Vui lòng thử lại."),
      });
      return false;
    } finally {
      if (isCurrent(attempt)) {
        const nextPending = { ...state.pendingAccounts };
        delete nextPending[accountId];
        update({ pendingAccounts: nextPending });
      }
    }
  }

  async function submitReport(input: ReportInput): Promise<ReportRecord | null> {
    if (state.reportBusy) return null;
    if (!UUID_PATTERN.test(input.targetId)) {
      update({ reportError: "Không xác định được mục tiêu báo cáo hợp lệ." });
      return null;
    }
    const trimmed = input.description?.trim() ?? "";
    if (input.reason === "OTHER" && !trimmed) {
      update({ reportError: "Vui lòng nhập mô tả bổ sung khi chọn “Lý do khác”." });
      return null;
    }
    if (Array.from(trimmed).length > 1000) {
      update({ reportError: "Mô tả bổ sung tối đa 1000 ký tự." });
      return null;
    }
    const attempt = generation;
    update({ reportBusy: true, reportError: "", lastReport: null });
    try {
      const record = await repository.report({
        targetType: input.targetType,
        targetId: input.targetId.toLowerCase(),
        reason: input.reason,
        ...(trimmed ? { description: trimmed } : {}),
      });
      if (!isCurrent(attempt)) return null;
      update({ reportBusy: false, reportError: "", lastReport: record });
      return record;
    } catch (error) {
      if (!isCurrent(attempt)) return null;
      update({
        reportBusy: false,
        reportError: safeError(error, "Chưa gửi được báo cáo. Vui lòng thử lại."),
      });
      return null;
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset,
    clearReportStatus() {
      update({ reportError: "", lastReport: null });
    },
    clearActionError() {
      update({ actionError: "" });
    },
    isBlocked(accountId: string) {
      return state.blocks.some(b => b.account.id === accountId);
    },
    loadBlocks: () => loadBlocks(false),
    refreshBlocks: () => loadBlocks(true),
    loadMoreBlocks,
    blockUser,
    unblockUser,
    submitReport,
    dispose() {
      reset();
      unsubscribe();
      listeners.clear();
    },
  };
}

export type ModerationModel = ReturnType<typeof createModerationModel>;
