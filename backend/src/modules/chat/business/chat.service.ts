import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { DataSource, EntityManager } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { AuthError } from "../../auth/business/auth-errors";
import { Listing } from "../../listings/business/listing.entity";
import type { InboxQuery, MessageQuery } from "../presentation/chat-validation";
import type { ChatInteractionPolicy, MessageSentHook, SentMessage } from "./chat-ports";
import { ChatMessage, Conversation, type ConversationRole } from "./conversation.entity";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ConversationRow = {
  id: string;
  lastSeq: number;
  createdAt: Date;
  updatedAt: Date;
  cursorAt: string | null;
  role: ConversationRole;
  lastReadSeq: number;
  listingId: string;
  listingType: "SELL" | "BUY" | "EXCHANGE";
  listingTitle: string;
  listingStatus: string;
  thumbnailUrl: string | null;
  counterpartId: string;
  counterpartName: string;
  counterpartAvatarUrl: string | null;
  counterpartSchoolName: string | null;
  lastMessageSeq: number | null;
  lastMessageSenderId: string | null;
  lastMessageText: string | null;
  lastMessageCreatedAt: Date | null;
};

const CONVERSATION_VIEW = `
SELECT c.id, c."lastSeq", c."createdAt", c."updatedAt",
  to_char(c."lastMessageAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt",
  p.role, p."lastReadSeq",
  l.id AS "listingId", l.type AS "listingType", l.title AS "listingTitle", l.status AS "listingStatus",
  media.url AS "thumbnailUrl",
  other.id AS "counterpartId", other.display_name AS "counterpartName", other.avatar_url AS "counterpartAvatarUrl",
  verified_school.name AS "counterpartSchoolName",
  msg.seq AS "lastMessageSeq", msg."senderId" AS "lastMessageSenderId", msg.text AS "lastMessageText", msg."createdAt" AS "lastMessageCreatedAt"
FROM "ConversationParticipant" p
JOIN "Conversation" c ON c.id = p."conversationId"
JOIN "Listing" l ON l.id = c."listingId"
JOIN "Account" other ON other.id = CASE WHEN p.role = 'OWNER' THEN c."initiatorId" ELSE c."ownerId" END
LEFT JOIN "SchoolEmailVerification" sev ON sev."accountId" = other.id AND sev."verifiedAt" IS NOT NULL
LEFT JOIN "School" verified_school ON verified_school.id = sev."schoolId"
LEFT JOIN "ListingImage" image ON image."listingId" = l.id AND image.position = 0
LEFT JOIN "ListingMedia" media ON media.id = image."mediaId"
LEFT JOIN "ChatMessage" msg ON msg."conversationId" = c.id AND msg.seq = c."lastSeq"
WHERE p."accountId" = $1`;

function isUniqueViolation(error: unknown, constraint: string): boolean {
  const driver = (error as { driverError?: { code?: string; constraint?: string } } | null)?.driverError;
  return driver?.code === "23505" && driver.constraint === constraint;
}

export class ChatService {
  constructor(
    private readonly source: DataSource,
    private readonly policy: ChatInteractionPolicy,
    private readonly hooks: readonly MessageSentHook[],
    private readonly cursorSecret: string = randomBytes(32).toString("hex"),
  ) {}

  private async lockActor(m: EntityManager, id: string) {
    const actor = await m.getRepository(Account).createQueryBuilder("a").addSelect("a.loginDisabledAt")
      .where("a.id = :id", { id }).setLock("pessimistic_write").getOne();
    if (!actor) throw new AuthError(401, "UNAUTHENTICATED");
    if (actor.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
  }

  private async toView(m: EntityManager, actorId: string, row: ConversationRow) {
    const canSend = row.listingStatus !== "REMOVED" && await this.policy.canInteract(m, actorId, row.counterpartId);
    return {
      id: row.id,
      listing: { id: row.listingId, type: row.listingType, title: row.listingTitle, status: row.listingStatus, thumbnailUrl: row.thumbnailUrl ?? null },
      counterpart: {
        id: row.counterpartId,
        displayName: row.counterpartName,
        avatarUrl: row.counterpartAvatarUrl,
        schoolVerified: !!row.counterpartSchoolName,
        schoolName: row.counterpartSchoolName ?? null,
      },
      myRole: row.role,
      lastMessage: row.lastMessageSeq === null ? null : {
        seq: row.lastMessageSeq,
        senderId: row.lastMessageSenderId!,
        text: row.lastMessageText!,
        createdAt: new Date(row.lastMessageCreatedAt!).toISOString(),
      },
      unreadCount: row.lastSeq - row.lastReadSeq,
      canSend,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  private messageDto(row: ChatMessage, viewerId: string) {
    return {
      id: row.id,
      conversationId: row.conversationId,
      seq: row.seq,
      senderId: row.senderId,
      text: row.text,
      createdAt: new Date(row.createdAt).toISOString(),
      clientMessageId: row.senderId === viewerId ? row.clientMessageId : null,
    };
  }

  async conversation(actorId: string, conversationId: string) {
    const rows: ConversationRow[] = await this.source.query(`${CONVERSATION_VIEW} AND c.id = $2`, [actorId, conversationId]);
    if (!rows.length) throw new AuthError(404, "NOT_FOUND");
    return this.toView(this.source.manager, actorId, rows[0]);
  }

  // Locks every account in one global id order; the Conversation insert needs FK locks on both accounts.
  private async lockAccountsInOrder(m: EntityManager, actorId: string, otherId: string | null) {
    const ids = [...new Set(otherId ? [actorId, otherId] : [actorId])].sort();
    for (const id of ids) {
      const row = await m.getRepository(Account).createQueryBuilder("a").addSelect("a.loginDisabledAt")
        .where("a.id = :id", { id }).setLock("pessimistic_write").getOne();
      if (id !== actorId) continue;
      if (!row) throw new AuthError(401, "UNAUTHENTICATED");
      if (row.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
    }
  }

  async open(actorId: string, listingId: string) {
    const result = await this.source.transaction(async m => {
      const listing = await m.getRepository(Listing).findOne({ where: { id: listingId }, select: { id: true, ownerId: true } });
      await this.lockAccountsInOrder(m, actorId, listing && listing.ownerId !== actorId ? listing.ownerId : null);
      if (!listing) throw new AuthError(404, "NOT_FOUND");
      if (listing.ownerId === actorId) throw new AuthError(409, "OWN_LISTING");
      const existing = await m.getRepository(Conversation).findOne({ where: { listingId, initiatorId: actorId }, select: { id: true } });
      if (existing) return { id: existing.id, created: false };
      const locked = await m.getRepository(Listing).createQueryBuilder("l").select(["l.id", "l.ownerId", "l.status"])
        .where("l.id = :id AND l.ownerId = :ownerId", { id: listingId, ownerId: listing.ownerId }).setLock("pessimistic_read").getOne();
      if (!locked || locked.status === "REMOVED") throw new AuthError(404, "NOT_FOUND");
      if (locked.status !== "OPEN") throw new AuthError(409, "LISTING_NOT_OPEN");
      if (!await this.policy.canInteract(m, actorId, locked.ownerId)) throw new AuthError(403, "INTERACTION_BLOCKED");
      const inserted: { id: string }[] = await m.query(
        `INSERT INTO "Conversation" ("listingId", "ownerId", "initiatorId") VALUES ($1, $2, $3)
         ON CONFLICT ("listingId", "initiatorId") DO NOTHING RETURNING id`,
        [listingId, locked.ownerId, actorId]);
      if (inserted.length) {
        await m.query(
          `INSERT INTO "ConversationParticipant" ("conversationId", "accountId", "role") VALUES ($1, $2, 'OWNER'), ($1, $3, 'INITIATOR')`,
          [inserted[0].id, locked.ownerId, actorId]);
        return { id: inserted[0].id, created: true };
      }
      const winner = await m.getRepository(Conversation).findOneOrFail({ where: { listingId, initiatorId: actorId }, select: { id: true } });
      return { id: winner.id, created: false };
    });
    return { conversation: await this.conversation(actorId, result.id), created: result.created };
  }

  private signature(data: string) { return createHmac("sha256", this.cursorSecret).update(data).digest("base64url"); }

  private decodeCursor(cursor: string, accountId: string): { at: string; id: string } {
    try {
      const [data, sig, ...extra] = cursor.split(".");
      if (!data || !/^[A-Za-z0-9_-]+$/.test(data) || !sig || !/^[A-Za-z0-9_-]+$/.test(sig) || extra.length) throw new Error();
      const expected = this.signature(data);
      if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) throw new Error();
      const value: unknown = JSON.parse(Buffer.from(data, "base64url").toString());
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
      const c = value as Record<string, unknown>;
      if (c.accountId !== accountId
        || typeof c.at !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(c.at) || !Number.isFinite(Date.parse(c.at))
        || typeof c.id !== "string" || !UUID.test(c.id)) throw new Error();
      return { at: c.at, id: c.id };
    } catch {
      throw new AuthError(400, "INVALID_CURSOR");
    }
  }

  async inbox(actorId: string, query: InboxQuery) {
    const params: unknown[] = [actorId];
    let sql = `${CONVERSATION_VIEW} AND c."lastSeq" > 0`;
    if (query.cursor) {
      const cursor = this.decodeCursor(query.cursor, actorId);
      params.push(cursor.at, cursor.id);
      sql += ` AND (c."lastMessageAt", c.id) < ($2::timestamptz, $3::uuid)`;
    }
    params.push(query.limit + 1);
    sql += ` ORDER BY c."lastMessageAt" DESC, c.id DESC LIMIT $${params.length}`;
    const rows: ConversationRow[] = await this.source.query(sql, params);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    let nextCursor: string | null = null;
    if (rows.length > query.limit && last) {
      const data = Buffer.from(JSON.stringify({ accountId: actorId, at: last.cursorAt, id: last.id })).toString("base64url");
      nextCursor = data + "." + this.signature(data);
    }
    const items = [];
    for (const row of page) items.push(await this.toView(this.source.manager, actorId, row));
    return { items, nextCursor };
  }

  async unreadTotal(actorId: string) {
    const [row]: { total: number }[] = await this.source.query(
      `SELECT COALESCE(SUM(c."lastSeq" - p."lastReadSeq"), 0)::int AS total
       FROM "ConversationParticipant" p JOIN "Conversation" c ON c.id = p."conversationId" WHERE p."accountId" = $1`,
      [actorId]);
    return { total: row.total };
  }

  async messages(actorId: string, conversationId: string, query: MessageQuery) {
    const qb = this.source.getRepository(ChatMessage).createQueryBuilder("m").where('m."conversationId" = :conversationId', { conversationId });
    if (query.after !== undefined) qb.andWhere("m.seq > :after", { after: query.after }).orderBy("m.seq", "ASC");
    else {
      if (query.before !== undefined) qb.andWhere("m.seq < :before", { before: query.before });
      qb.orderBy("m.seq", "DESC");
    }
    const rows = await qb.limit(query.limit + 1).getMany();
    const more = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    if (query.after === undefined) page.reverse();
    const edge = query.after === undefined ? page[0] : page.at(-1);
    return {
      items: page.map(row => this.messageDto(row, actorId)),
      nextCursor: more && edge ? String(edge.seq) : null,
    };
  }

  private replay(existing: ChatMessage, text: string, actorId: string) {
    if (existing.text !== text) throw new AuthError(409, "IDEMPOTENCY_CONFLICT");
    return { message: this.messageDto(existing, actorId), replayed: true };
  }

  async send(actorId: string, conversationId: string, clientMessageId: string, text: string) {
    try {
      return await this.source.transaction(async m => {
        await this.lockActor(m, actorId);
        // Lock order Account -> Conversation -> Listing; keep it in every chat write.
        const conversation = await m.getRepository(Conversation).createQueryBuilder("c")
          .where("c.id = :id", { id: conversationId }).setLock("pessimistic_write").getOne();
        if (!conversation) throw new AuthError(404, "NOT_FOUND");
        const existing = await m.getRepository(ChatMessage).findOneBy({ conversationId, senderId: actorId, clientMessageId });
        if (existing) return this.replay(existing, text, actorId);
        const listing = await m.getRepository(Listing).createQueryBuilder("l").select(["l.id", "l.status"])
          .where("l.id = :id", { id: conversation.listingId }).setLock("pessimistic_read").getOneOrFail();
        if (listing.status === "REMOVED") throw new AuthError(409, "CONVERSATION_READ_ONLY");
        const recipientId = conversation.ownerId === actorId ? conversation.initiatorId : conversation.ownerId;
        if (!await this.policy.canInteract(m, actorId, recipientId)) throw new AuthError(403, "INTERACTION_BLOCKED");
        // statement_timestamp(), not now(): now() is BEGIN time and can predate a sender that committed while we waited.
        await m.query(
          `UPDATE "Conversation" SET "lastSeq" = "lastSeq" + 1, "lastMessageAt" = statement_timestamp(), "updatedAt" = statement_timestamp() WHERE id = $1`,
          [conversationId]);
        const [row]: { id: string; seq: number; createdAt: Date }[] = await m.query(
          `INSERT INTO "ChatMessage" ("conversationId", "seq", "senderId", "text", "clientMessageId", "createdAt")
           SELECT c.id, c."lastSeq", $2, $3, $4, c."lastMessageAt" FROM "Conversation" c WHERE c.id = $1
           RETURNING id, seq, "createdAt"`,
          [conversationId, actorId, text, clientMessageId]);
        const message = Object.assign(new ChatMessage(), { ...row, conversationId, senderId: actorId, text, clientMessageId });
        await m.query(
          `UPDATE "ConversationParticipant" SET "lastReadSeq" = GREATEST("lastReadSeq", $3) WHERE "conversationId" = $1 AND "accountId" = $2`,
          [conversationId, actorId, message.seq]);
        const sent: SentMessage = {
          id: message.id, conversationId, seq: message.seq, senderId: actorId, recipientId,
          listingId: conversation.listingId, createdAt: message.createdAt,
        };
        for (const hook of this.hooks) await hook.onMessageSent(m, sent);
        return { message: this.messageDto(message, actorId), replayed: false };
      });
    } catch (error) {
      if (!isUniqueViolation(error, "UQ_ChatMessage_sender_client")) throw error;
      // The failed transaction is aborted; re-read on a fresh connection.
      const existing = await this.source.getRepository(ChatMessage).findOneBy({ conversationId, senderId: actorId, clientMessageId });
      if (!existing) throw error;
      return this.replay(existing, text, actorId);
    }
  }

  async markRead(actorId: string, conversationId: string, seq: number) {
    return this.source.transaction(async m => {
      await this.lockActor(m, actorId);
      // TypeORM returns [rows, rowCount] for UPDATE ... RETURNING on Postgres.
      const [rows]: [{ unreadCount: number }[], number] = await m.query(
        `UPDATE "ConversationParticipant" p SET "lastReadSeq" = GREATEST(p."lastReadSeq", LEAST($3::int, c."lastSeq"))
         FROM "Conversation" c
         WHERE c.id = p."conversationId" AND p."conversationId" = $1 AND p."accountId" = $2
         RETURNING c."lastSeq" - p."lastReadSeq" AS "unreadCount"`,
        [conversationId, actorId, seq]);
      if (!rows.length) throw new AuthError(404, "NOT_FOUND");
      return { unreadCount: rows[0].unreadCount };
    });
  }
}
