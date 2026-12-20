import type { DataSource, EntityManager } from "typeorm";
import { DevicePushToken } from "./device-push-token.entity";
import { NotificationPreference } from "./notification-preference.entity";
import { Notification, type NotificationCategory, type NotificationType } from "./notification.entity";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_TOKEN_RE = /^(?:ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export type PushPayload = {
  title: string;
  body: string;
  data: Record<string, unknown>;
};

export async function sendExpoPush(
  source: DataSource,
  recipientId: string,
  payload: PushPayload,
  request: typeof fetch = fetch,
): Promise<void> {
  try {
    const category = payload.data?.category;
    if (category === "MESSAGE" || category === "LISTING" || category === "ACCOUNT") {
      const pref = await source.getRepository(NotificationPreference).findOneBy({ accountId: recipientId });
      if (pref) {
        if (category === "MESSAGE" && !pref.messages) return;
        if (category === "LISTING" && !pref.listings) return;
        if (category === "ACCOUNT" && !pref.accountUpdates) return;
      }
    }
    const tokens = await source.getRepository(DevicePushToken).find({
      where: { accountId: recipientId },
      select: { id: true, token: true },
    });
    const valid = tokens.filter(row => EXPO_TOKEN_RE.test(row.token));
    if (!valid.length) return;

    const messages = valid.map(row => ({
      to: row.token,
      sound: "default",
      title: payload.title,
      body: payload.body,
      data: payload.data,
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await request(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(messages),
        signal: controller.signal,
      });
      if (!response.ok) return;
      const body = (await response.json().catch(() => null)) as {
        data?: { status?: string; details?: { error?: string } }[];
      } | null;
      const tickets = Array.isArray(body?.data) ? body.data : [];
      const staleIds: string[] = [];
      tickets.forEach((ticket, index) => {
        if (ticket?.status === "error" && ticket?.details?.error === "DeviceNotRegistered" && valid[index]) {
          staleIds.push(valid[index].id);
        }
      });
      if (staleIds.length) {
        await source.getRepository(DevicePushToken).delete(staleIds);
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    /* Push delivery is best-effort and must never fail the primary user action. */
  }
}

export async function recordNotification(
  em: EntityManager,
  input: {
    recipientId: string;
    type: NotificationType;
    category: NotificationCategory;
    listingId?: string | null;
    actorId?: string | null;
    title: string;
    body: string;
    createdAt?: Date;
  },
): Promise<void> {
  await em.insert(Notification, {
    recipientId: input.recipientId,
    type: input.type,
    category: input.category,
    conversationId: null,
    messageId: null,
    listingId: input.listingId ?? null,
    actorId: input.actorId ?? null,
    seq: null,
    title: input.title,
    body: input.body,
    createdAt: input.createdAt ?? new Date(),
  });
}
