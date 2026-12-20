import { createHmac, timingSafeEqual } from "node:crypto";
import type { DataSource } from "typeorm";
import { AuthError } from "../../auth/business/auth-errors";
import type { NotificationQuery } from "../presentation/notification-validation";
import { DevicePushToken, type PushPlatform } from "./device-push-token.entity";
import { NotificationPreference } from "./notification-preference.entity";
import type { NotificationCategory, NotificationType } from "./notification.entity";

const VISIBLE = `n."recipientId" = $1 AND (
  n.category <> 'MESSAGE' OR EXISTS (
    SELECT 1 FROM "ConversationParticipant" p
    WHERE p."conversationId" = n."conversationId" AND p."accountId" = n."recipientId"
  )
)`;

const VIEW = `
SELECT n.id, n.type, n.category, n."createdAt", n."readAt", n."conversationId", n."messageId", n.seq,
  n.title AS "notificationTitle", n.body AS "notificationBody",
  to_char(n."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt",
  n."listingId", l.title AS "listingTitle", media.url AS "thumbnailUrl",
  n."actorId", a.display_name AS "displayName", a.avatar_url AS "avatarUrl"
FROM "Notification" n
LEFT JOIN "Account" a ON a.id = n."actorId"
LEFT JOIN "Listing" l ON l.id = n."listingId"
LEFT JOIN "ListingImage" image ON image."listingId" = l.id AND image.position = 0
LEFT JOIN "ListingMedia" media ON media.id = image."mediaId"
WHERE ${VISIBLE}`;

type NotificationRow = {
  id: string;
  type: NotificationType;
  category: NotificationCategory;
  createdAt: Date;
  readAt: Date | null;
  conversationId: string | null;
  messageId: string | null;
  seq: number | null;
  notificationTitle: string | null;
  notificationBody: string | null;
  cursorAt: string;
  listingId: string | null;
  listingTitle: string | null;
  thumbnailUrl: string | null;
  actorId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

function item(row: NotificationRow) {
  return {
    id: row.id,
    type: row.type,
    category: row.category,
    read: row.readAt !== null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    conversation: row.conversationId ? { id: row.conversationId } : null,
    message: row.messageId && row.seq !== null ? { id: row.messageId, seq: row.seq } : null,
    listing: row.listingId && row.listingTitle
      ? { id: row.listingId, title: row.listingTitle, thumbnailUrl: row.thumbnailUrl }
      : null,
    actor: row.actorId && row.displayName
      ? { id: row.actorId, displayName: row.displayName, avatarUrl: row.avatarUrl }
      : null,
    ...(row.notificationTitle ? { title: row.notificationTitle } : {}),
    ...(row.notificationBody ? { body: row.notificationBody } : {}),
  };
}

export class NotificationService {
  constructor(private readonly source: DataSource, private readonly cursorSecret: string) {}

  private signature(actorId: string, query: NotificationQuery, data: string) {
    return createHmac("sha256", this.cursorSecret)
      .update(JSON.stringify(["notifications", actorId, query.category, query.unreadOnly, data]))
      .digest("base64url");
  }

  private decodeCursor(actorId: string, query: NotificationQuery, cursor: string) {
    const [data, signature, ...rest] = cursor.split(".");
    const expected = this.signature(actorId, query, data);
    if (!data || rest.length || !signature || !/^[A-Za-z0-9_-]{43}$/.test(signature)
      || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      throw new AuthError(400, "INVALID_CURSOR");
    }
    return JSON.parse(Buffer.from(data, "base64url").toString()) as { at: string; id: string };
  }

  async list(actorId: string, query: NotificationQuery) {
    const params: unknown[] = [actorId];
    let sql = VIEW;
    if (query.category) sql += ` AND n.category = $${params.push(query.category)}`;
    if (query.unreadOnly) sql += ' AND n."readAt" IS NULL';
    if (query.cursor) {
      const cursor = this.decodeCursor(actorId, query, query.cursor);
      sql += ` AND (n."createdAt", n.id) < ($${params.push(cursor.at)}::timestamptz, $${params.push(cursor.id)}::uuid)`;
    }
    sql += ` ORDER BY n."createdAt" DESC, n.id DESC LIMIT $${params.push(query.limit + 1)}`;
    const rows: NotificationRow[] = await this.source.query(sql, params);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    let nextCursor: string | null = null;
    if (last && rows.length > query.limit) {
      const data = Buffer.from(JSON.stringify({ at: last.cursorAt, id: last.id })).toString("base64url");
      nextCursor = data + "." + this.signature(actorId, query, data);
    }
    return { items: page.map(item), nextCursor };
  }

  async unreadCount(actorId: string) {
    const rows: { category: NotificationCategory; count: number }[] = await this.source.query(
      `SELECT n.category, count(*)::int AS count FROM "Notification" n
       WHERE ${VISIBLE} AND n."readAt" IS NULL GROUP BY n.category`, [actorId]);
    const byCategory = { MESSAGE: 0, LISTING: 0, ACCOUNT: 0 };
    for (const row of rows) byCategory[row.category] = row.count;
    return { total: byCategory.MESSAGE + byCategory.LISTING + byCategory.ACCOUNT, byCategory };
  }

  async markRead(actorId: string, id: string) {
    return this.source.transaction(async em => {
      const [, updated] = await em.query(
        `UPDATE "Notification" n SET "readAt" = COALESCE(n."readAt", statement_timestamp())
         WHERE n.id = $2 AND ${VISIBLE} RETURNING n.id`, [actorId, id]);
      if (!updated) throw new AuthError(404, "NOT_FOUND");
      const [row]: NotificationRow[] = await em.query(`${VIEW} AND n.id = $2`, [actorId, id]);
      if (!row) throw new AuthError(404, "NOT_FOUND");
      return { notification: item(row) };
    });
  }

  async readAll(actorId: string, category?: NotificationCategory) {
    const [, updated]: [unknown[], number] = await this.source.query(
      `UPDATE "Notification" target SET "readAt" = statement_timestamp()
       FROM (SELECT n.id FROM "Notification" n
             WHERE ${VISIBLE} AND n."readAt" IS NULL ${category ? "AND n.category = $2" : ""}
             ORDER BY n.id FOR UPDATE OF n) s
       WHERE target.id = s.id AND target."readAt" IS NULL`,
      category ? [actorId, category] : [actorId]);
    return { updated };
  }

  async registerPushToken(actorId: string, token: string, platform: PushPlatform) {
    await this.source.query(
      `INSERT INTO "DevicePushToken" ("accountId", "token", "platform", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, NOW(), NOW())
       ON CONFLICT ("token") DO UPDATE
         SET "accountId" = EXCLUDED."accountId",
             "platform" = EXCLUDED."platform",
             "updatedAt" = NOW()`,
      [actorId, token, platform],
    );
    return { registered: true };
  }

  async unregisterPushToken(actorId: string, token: string) {
    await this.source.getRepository(DevicePushToken).delete({ accountId: actorId, token });
    return { unregistered: true };
  }

  async getPreferences(actorId: string) {
    const row = await this.source.getRepository(NotificationPreference).findOneBy({ accountId: actorId });
    return {
      preferences: {
        messages: row?.messages ?? true,
        listings: row?.listings ?? true,
        account: row?.accountUpdates ?? true,
      },
    };
  }

  async updatePreferences(
    actorId: string,
    patch: { messages?: boolean; listings?: boolean; account?: boolean },
  ) {
    const existing = await this.source.getRepository(NotificationPreference).findOneBy({ accountId: actorId });
    const next = {
      accountId: actorId,
      messages: patch.messages ?? existing?.messages ?? true,
      listings: patch.listings ?? existing?.listings ?? true,
      accountUpdates: patch.account ?? existing?.accountUpdates ?? true,
    };
    await this.source.getRepository(NotificationPreference).save(next);
    return {
      preferences: {
        messages: next.messages,
        listings: next.listings,
        account: next.accountUpdates,
      },
    };
  }
}
