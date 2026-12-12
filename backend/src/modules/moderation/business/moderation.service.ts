import { createHmac, timingSafeEqual } from "node:crypto";
import type { DataSource, EntityManager } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { AuthError } from "../../auth/business/auth-errors";
import { ConversationParticipant } from "../../chat/business/conversation.entity";
import { Listing } from "../../listings/business/listing.entity";
import type { BlockQuery, CreateReport } from "../presentation/moderation-validation";
import { AccountBlock, Report } from "./moderation.entity";

type BlockRow = Pick<Account, "id" | "displayName" | "avatarUrl"> & { createdAt: Date; cursorAt: string };

function blockView(account: Pick<Account, "id" | "displayName" | "avatarUrl">, createdAt: Date) {
  return {
    account: { id: account.id, displayName: account.displayName, avatarUrl: account.avatarUrl },
    blockedAt: createdAt.toISOString(),
  };
}

export class ModerationService {
  constructor(private readonly source: DataSource, private readonly cursorSecret: string) {}

  private async lockAccounts(m: EntityManager, actorId: string, targetId?: string) {
    const ids = [...new Set(targetId ? [actorId, targetId] : [actorId])].sort();
    // Lock in chat order even when the target sorts before the actor.
    const accounts = await m.getRepository(Account).createQueryBuilder("a")
      .select(["a.id", "a.displayName", "a.avatarUrl"]).addSelect("a.loginDisabledAt")
      .where("a.id IN (:...ids)", { ids }).orderBy("a.id", "ASC").setLock("pessimistic_write").getMany();
    const actor = accounts.find(a => a.id === actorId);
    if (!actor) throw new AuthError(401, "UNAUTHENTICATED");
    if (actor.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
    return accounts.find(a => a.id === targetId);
  }

  private async requireAccountContext(m: EntityManager, actorId: string, targetId: string) {
    if (await m.existsBy(Listing, { ownerId: targetId, status: "OPEN" })) return;
    const shared = await m.getRepository(ConversationParticipant).createQueryBuilder("mine")
      .innerJoin(ConversationParticipant, "other", "other.conversationId = mine.conversationId")
      .where("mine.accountId = :actorId AND other.accountId = :targetId", { actorId, targetId }).getExists();
    if (!shared) throw new AuthError(404, "NOT_FOUND");
  }

  private async requireListingContext(m: EntityManager, actorId: string, listingId: string) {
    const listing = await m.getRepository(Listing).createQueryBuilder("l")
      .select(["l.id", "l.ownerId", "l.status"]).where("l.id = :listingId", { listingId })
      .setLock("pessimistic_read").getOne();
    if (!listing || listing.status === "REMOVED") throw new AuthError(404, "NOT_FOUND");
    if (listing.ownerId === actorId) throw new AuthError(409, "CANNOT_TARGET_SELF");
    if (listing.status === "OPEN") return;
    const member = await m.existsBy(ConversationParticipant, { accountId: actorId, conversation: { listingId } });
    if (!member) throw new AuthError(404, "NOT_FOUND");
  }

  async report(actorId: string, input: CreateReport) {
    const { targetType, targetId, reason, description } = input;
    return this.source.transaction(async m => {
      if (targetType === "ACCOUNT") {
        const target = await this.lockAccounts(m, actorId, targetId);
        if (actorId === targetId) throw new AuthError(409, "CANNOT_TARGET_SELF");
        if (!target) throw new AuthError(404, "NOT_FOUND");
        await this.requireAccountContext(m, actorId, targetId);
      } else {
        await this.lockAccounts(m, actorId);
        await this.requireListingContext(m, actorId, targetId);
      }

      const column = targetType === "ACCOUNT" ? "targetAccountId" : "targetListingId";
      const inserted: { id: string }[] = await m.query(
        `INSERT INTO "Report" ("reporterId", "targetType", "${column}", "reason", "description")
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT ("reporterId", "${column}") WHERE "status" = 'PENDING' AND "${column}" IS NOT NULL
         DO NOTHING RETURNING "id"`, [actorId, targetType, targetId, reason, description]);
      const created = inserted.length > 0;
      const row = await m.findOneByOrFail(Report, created
        ? { id: inserted[0].id }
        : { reporterId: actorId, [column]: targetId, status: "PENDING" });
      if (row.reason !== reason || row.description !== description) throw new AuthError(409, "REPORT_ALREADY_PENDING");
      return {
        created,
        report: { id: row.id, targetType, targetId, reason, description, status: row.status, createdAt: row.createdAt.toISOString() },
      };
    });
  }

  async block(actorId: string, targetId: string) {
    return this.source.transaction(async m => {
      const target = await this.lockAccounts(m, actorId, targetId);
      if (actorId === targetId) throw new AuthError(409, "CANNOT_TARGET_SELF");
      if (!target) throw new AuthError(404, "NOT_FOUND");
      const key = { blockerId: actorId, blockedId: targetId };
      const existing = await m.findOneBy(AccountBlock, key);
      if (existing) return { created: false, block: blockView(target, existing.createdAt) };
      await this.requireAccountContext(m, actorId, targetId);
      const saved = await m.save(AccountBlock, key);
      return { created: true, block: blockView(target, saved.createdAt) };
    });
  }

  async unblock(actorId: string, targetId: string) {
    await this.source.transaction(async m => {
      await this.lockAccounts(m, actorId, targetId);
      await m.delete(AccountBlock, { blockerId: actorId, blockedId: targetId });
    });
  }

  private signature(actorId: string, data: string) {
    return createHmac("sha256", this.cursorSecret).update(`blocks:${actorId}:${data}`).digest("base64url");
  }

  private decodeCursor(actorId: string, cursor: string) {
    const [data, signature, ...rest] = cursor.split(".");
    if (!data || !signature || rest.length || !/^[A-Za-z0-9_-]+$/.test(signature)) throw new AuthError(400, "INVALID_CURSOR");
    const expected = this.signature(actorId, data);
    if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      throw new AuthError(400, "INVALID_CURSOR");
    }
    const [at, id] = Buffer.from(data, "base64url").toString().split("|");
    return { at, id };
  }

  async blocks(actorId: string, query: BlockQuery) {
    const params: unknown[] = [actorId, query.limit + 1];
    if (query.cursor) {
      const { at, id } = this.decodeCursor(actorId, query.cursor);
      params.push(at, id);
    }
    const rows: BlockRow[] = await this.source.query(
      `SELECT a.id, a.display_name AS "displayName", a.avatar_url AS "avatarUrl", b."createdAt",
              to_char(b."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt"
       FROM "AccountBlock" b JOIN "Account" a ON a.id = b."blockedId"
       WHERE b."blockerId" = $1
       ${query.cursor ? 'AND (b."createdAt", b."blockedId") < ($3::timestamptz, $4::uuid)' : ""}
       ORDER BY b."createdAt" DESC, b."blockedId" DESC LIMIT $2`, params);
    const page = rows.slice(0, query.limit);
    let nextCursor: string | null = null;
    const last = page.at(-1);
    if (last && rows.length > query.limit) {
      const data = Buffer.from(`${last.cursorAt}|${last.id}`).toString("base64url");
      nextCursor = data + "." + this.signature(actorId, data);
    }
    return { items: page.map(row => blockView(row, row.createdAt)), nextCursor };
  }
}
