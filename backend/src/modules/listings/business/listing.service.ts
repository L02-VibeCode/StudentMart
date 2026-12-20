import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { DataSource, EntityManager } from "typeorm";
import { Listing, ListingImage, ListingCategory, ListingMutation } from "./listing.entity";
import { ListingMedia } from "./listing-media.entity";
import { ListingMediaService } from "./listing-media.service";
import { Account } from "../../accounts/business/account.entity";
import { Area } from "../../accounts/business/catalog.entity";
import { AuthError } from "../../auth/business/auth-errors";
import { recordNotification, sendExpoPush } from "../../notifications/business/notification-publisher";
import type { CreateListingInput, PublicListingQuery, UpdateListingInput } from "../presentation/listing-validation";
function canonical(v: unknown): string {
    if (v === null || typeof v !== "object")
        return JSON.stringify(v);
    if (Array.isArray(v))
        return "[" + v.map(canonical).join(",") + "]";
    return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canonical((v as Record<string, unknown>)[k])).join(",") + "}";
}
export class ListingService {
    constructor(private readonly source: DataSource, private readonly media: ListingMediaService, private readonly cursorSecret: string = randomBytes(32).toString("hex")) { }
    async categories() {
        const rows = await this.source
            .getRepository(ListingCategory)
            .createQueryBuilder("c")
            .leftJoin(Listing, "l", 'l."categoryId" = c.id AND l.status = :status', { status: "OPEN" })
            .select("c.id", "id")
            .addSelect("c.code", "code")
            .addSelect("c.name", "name")
            .groupBy("c.id")
            .addGroupBy("c.code")
            .addGroupBy("c.name")
            .orderBy("COUNT(l.id)", "DESC")
            .addOrderBy('MAX(l."createdAt")', "DESC", "NULLS LAST")
            .addOrderBy("c.name", "ASC")
            .addOrderBy("c.id", "ASC")
            .getRawMany<{ id: string; code: string; name: string }>();
        return rows.map(row => ({ id: row.id, code: row.code, name: row.name }));
    }
    private async actor(m: EntityManager, id: string) { const a = await m.getRepository(Account).createQueryBuilder("a").addSelect("a.loginDisabledAt").where("a.id=:id", { id }).setLock("pessimistic_write").getOne(); if (!a)
        throw new AuthError(401, "UNAUTHENTICATED"); if (a.loginDisabledAt)
        throw new AuthError(403, "FORBIDDEN"); }
    async read(ownerId: string, id: string, m: EntityManager = this.source.manager) {
        const row = await m.getRepository(Listing).findOne({ where: { id, ownerId }, relations: { owner: true, category: true, area: true } });
        if (!row)
            throw new AuthError(404, "NOT_FOUND");
        const images = await m.getRepository(ListingImage).find({ where: { listingId: id }, relations: { media: true }, order: { position: "ASC" } });
        const common = { id: row.id, type: row.type, title: row.title, description: row.description, category: { id: row.category.id, name: row.category.name }, area: { id: row.area.id, name: row.area.name }, images: images.map(i => ({ id: i.media.id, url: i.media.url!, width: i.media.width, height: i.media.height })), owner: { id: row.owner.id, displayName: row.owner.displayName, avatarUrl: row.owner.avatarUrl }, lifecycle: { status: row.status, completion: row.completion ?? null, removalActor: row.removalActor ?? null }, version: row.version, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
        return { ...common, ...(row.type === "SELL" ? { price: row.price, condition: row.condition } : row.type === "BUY" ? { budget: row.budget } : { condition: row.condition, exchangeWanted: row.exchangeWanted }) };
    }
    private signature(data: string) { return createHmac("sha256", this.cursorSecret).update(data).digest("base64url"); }
    async list(ownerId: string, query: {
        status?: string;
        limit: number;
        cursor?: string;
    }) {
        const qb = this.source.getRepository(Listing).createQueryBuilder("l").where('l."ownerId"=:ownerId', { ownerId });
        if (query.status)
            qb.andWhere('l.status=:status', { status: query.status });
        if (query.cursor) {
            try {
                const [data, sig, ...extra] = query.cursor.split(".");
                const expected = this.signature(data);
                if (extra.length || !sig || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
                    throw new Error();
                const c = JSON.parse(Buffer.from(data, "base64url").toString());
                if (c.ownerId !== ownerId || c.status !== (query.status ?? null) || typeof c.createdAt !== "string" || !/^\d{4}-/.test(c.createdAt) || !Number.isFinite(Date.parse(c.createdAt)) || typeof c.id !== "string" || !/^[0-9a-f-]{36}$/.test(c.id))
                    throw new Error();
                qb.andWhere('(l."createdAt",l.id) < (:createdAt,:id)', { createdAt: c.createdAt, id: c.id });
            }
            catch {
                throw new AuthError(400, "INVALID_CURSOR");
            }
        }
        const result = await qb.addSelect(`to_char(l."createdAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, "cursor_created_at").orderBy('l."createdAt"', "DESC").addOrderBy("l.id", "DESC").take(query.limit + 1).getRawAndEntities();
        const rows = result.entities;
        const more = rows.length > query.limit;
        const page = rows.slice(0, query.limit);
        const last = page.at(-1);
        let nextCursor: string | null = null;
        if (more && last) {
            const data = Buffer.from(JSON.stringify({ ownerId, status: query.status ?? null, createdAt: result.raw[page.length - 1].cursor_created_at, id: last.id })).toString("base64url");
            nextCursor = data + "." + this.signature(data);
        }
        return { items: await Promise.all(page.map(r => this.read(ownerId, r.id))), nextCursor };
    }
    async listPublic(query: PublicListingQuery) {
        const filters = {
            q: query.q ?? null,
            type: query.type ?? null,
            categoryId: query.categoryId ?? null,
            areaId: query.areaId ?? null,
            minPrice: query.minPrice ?? null,
            maxPrice: query.maxPrice ?? null,
        };
        const qb = this.source.getRepository(Listing).createQueryBuilder("l")
            .innerJoin("l.owner", "owner")
            .innerJoin("l.category", "category")
            .innerJoin("l.area", "area")
            .where('l.status = :status', { status: "OPEN" })
            .select("l.id", "id")
            .addSelect("l.type", "type")
            .addSelect("l.title", "title")
            .addSelect("l.price", "price")
            .addSelect("l.budget", "budget")
            .addSelect("l.condition", "condition")
            .addSelect("l.exchangeWanted", "exchangeWanted")
            .addSelect("l.createdAt", "createdAt")
            .addSelect("category.id", "categoryId")
            .addSelect("category.name", "categoryName")
            .addSelect("area.id", "areaId")
            .addSelect("area.name", "areaName")
            .addSelect("owner.id", "ownerId")
            .addSelect("owner.displayName", "ownerName")
            .addSelect("owner.avatarUrl", "ownerAvatarUrl")
            .addSelect(`to_char(l."createdAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`, "cursor_created_at");
        if (query.q) {
            const search = query.q.replace(/[\\%_]/g, "\\$&");
            const compact = query.q.replace(/\s+/g, "").replace(/[\\%_]/g, "\\$&");
            qb.andWhere(
                "(l.title ILIKE :search OR l.description ILIKE :search OR regexp_replace(l.title, '\\s+', '', 'g') ILIKE :compact OR regexp_replace(l.description, '\\s+', '', 'g') ILIKE :compact)",
                { search: `%${search}%`, compact: `%${compact}%` },
            );
        }
        if (query.type) qb.andWhere("l.type = :type", { type: query.type });
        if (query.categoryId) qb.andWhere("l.categoryId = :categoryId", { categoryId: query.categoryId });
        if (query.areaId) qb.andWhere("l.areaId = :areaId", { areaId: query.areaId });
        if (query.minPrice !== undefined) qb.andWhere("l.type = 'SELL' AND l.price >= :minPrice", { minPrice: query.minPrice });
        if (query.maxPrice !== undefined) qb.andWhere("l.type = 'SELL' AND l.price <= :maxPrice", { maxPrice: query.maxPrice });
        if (query.cursor) {
            try {
                const [data, sig, ...extra] = query.cursor.split(".");
                if (!data || !/^[A-Za-z0-9_-]+$/.test(data) || !sig || !/^[A-Za-z0-9_-]+$/.test(sig) || extra.length)
                    throw new Error();
                const expected = this.signature(data);
                if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
                    throw new Error();
                const cursor: unknown = JSON.parse(Buffer.from(data, "base64url").toString());
                if (!cursor || typeof cursor !== "object" || Array.isArray(cursor))
                    throw new Error();
                const value = cursor as Record<string, unknown>;
                if (canonical(value.filters) !== canonical(filters)
                    || typeof value.createdAt !== "string"
                    || !/^\d{4}-\d{2}-\d{2}T/.test(value.createdAt)
                    || !Number.isFinite(Date.parse(value.createdAt))
                    || typeof value.id !== "string"
                    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id))
                    throw new Error();
                qb.andWhere('(l."createdAt", l.id) < (:createdAt, :id)', { createdAt: value.createdAt, id: value.id });
            }
            catch {
                throw new AuthError(400, "INVALID_CURSOR");
            }
        }
        const rows = await qb.orderBy('l."createdAt"', "DESC").addOrderBy("l.id", "DESC")
            .take(query.limit + 1).getRawMany<{
                id: string;
                type: "SELL" | "BUY" | "EXCHANGE";
                title: string;
                price: number | null;
                budget: number | null;
                condition: "USED_GOOD" | "USED_FAIR" | "NEEDS_REPAIR" | null;
                exchangeWanted: string | null;
                createdAt: Date | string;
                categoryId: string;
                categoryName: string;
                areaId: string;
                areaName: string;
                ownerId: string;
                ownerName: string;
                ownerAvatarUrl: string | null;
                cursor_created_at: string;
            }>();
        const more = rows.length > query.limit;
        const page = rows.slice(0, query.limit);
        const ids = page.map(row => row.id);
        const thumbnails = ids.length ? await this.source.getRepository(ListingImage).createQueryBuilder("image")
            .innerJoin("image.media", "media")
            .select("image.listingId", "listingId")
            .addSelect("media.url", "url")
            .where("image.listingId IN (:...ids)", { ids })
            .orderBy("image.listingId", "ASC")
            .addOrderBy("image.position", "ASC")
            .getRawMany<{ listingId: string; url: string | null }>() : [];
        const thumbnailByListing = new Map<string, string>();
        for (const image of thumbnails) {
            if (image.url && !thumbnailByListing.has(image.listingId)) thumbnailByListing.set(image.listingId, image.url);
        }
        let nextCursor: string | null = null;
        const last = page.at(-1);
        if (more && last) {
            const data = Buffer.from(JSON.stringify({
                filters,
                createdAt: last.cursor_created_at,
                id: last.id,
            })).toString("base64url");
            nextCursor = data + "." + this.signature(data);
        }
        return {
            items: page.map(row => ({
                id: row.id,
                type: row.type,
                title: row.title,
                category: { id: row.categoryId, name: row.categoryName },
                area: { id: row.areaId, name: row.areaName },
                thumbnailUrl: thumbnailByListing.get(row.id) ?? null,
                owner: { id: row.ownerId, displayName: row.ownerName, avatarUrl: row.ownerAvatarUrl },
                createdAt: new Date(row.createdAt).toISOString(),
                ...(row.type === "SELL" ? { price: row.price, condition: row.condition } : {}),
                ...(row.type === "BUY" ? { budget: row.budget } : {}),
                ...(row.type === "EXCHANGE" ? { exchangeWanted: row.exchangeWanted } : {}),
            })),
            nextCursor,
        };
    }
    async readPublic(id: string) {
        const row = await this.source.getRepository(Listing).findOne({
            where: { id, status: "OPEN" },
            relations: { owner: true, category: true, area: true },
        });
        if (!row) throw new AuthError(404, "NOT_FOUND");
        const images = await this.source.getRepository(ListingImage).find({
            where: { listingId: id },
            relations: { media: true },
            order: { position: "ASC" },
        });
        return {
            id: row.id,
            type: row.type,
            title: row.title,
            description: row.description,
            category: { id: row.category.id, name: row.category.name },
            area: { id: row.area.id, name: row.area.name },
            images: images.map(image => ({
                id: image.media.id,
                url: image.media.url!,
                width: image.media.width,
                height: image.media.height,
            })),
            owner: { id: row.owner.id, displayName: row.owner.displayName, avatarUrl: row.owner.avatarUrl },
            lifecycle: { status: "OPEN" as const, completion: null },
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            ...(row.type === "SELL"
                ? { price: row.price, condition: row.condition }
                : row.type === "BUY"
                    ? { budget: row.budget }
                    : { condition: row.condition, exchangeWanted: row.exchangeWanted }),
        };
    }
    async submission(actorId: string, key: string) { const r = await this.source.getRepository(ListingMutation).findOneBy({ actorId, key }); if (!r)
        throw new AuthError(404, "NOT_FOUND"); return { key: r.key, operation: r.operation, state: r.replayUntil.getTime() <= Date.now() ? "EXPIRED" : r.state, listingId: r.listingId, resultVersion: r.resultVersion, errorCode: r.errorCode, replayUntil: r.replayUntil.toISOString() }; }
    private async mutate(actorId: string, key: string, operation: string, target: string, input: unknown, action: (m: EntityManager) => Promise<ReturnType<ListingService["read"]> extends Promise<infer R> ? R : never>) {
        const hash = createHash("sha256").update((operation === "CREATE" ? "POST:/listings" : operation + ":" + target) + ":" + canonical(input)).digest("hex");
        const runner = this.source.createQueryRunner();
        await runner.connect();
        let locked = false;
        try {
            locked = (await runner.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked", [actorId + ":" + key]))[0].locked;
            if (!locked)
                throw new AuthError(409, "IDEMPOTENCY_IN_PROGRESS", 1);
            const repo = runner.manager.getRepository(ListingMutation);
            let attempt = await repo.createQueryBuilder("m").addSelect("m.snapshot").where("m.actorId=:actorId AND m.key=:key", { actorId, key }).getOne();
            if (attempt) {
                if (attempt.hash !== hash || attempt.operation !== operation)
                    throw new AuthError(409, "IDEMPOTENCY_CONFLICT");
                if (attempt.replayUntil.getTime() <= Date.now())
                    throw new AuthError(410, "IDEMPOTENCY_EXPIRED");
                if (attempt.state === "SUCCEEDED")
                    return { listing: attempt.snapshot, replayed: true };
                if (attempt.state === "FAILED")
                    throw new AuthError(attempt.errorStatus!, attempt.errorCode as any);
            }
            else
                attempt = await repo.save(repo.create({ actorId, key, hash, operation, state: "PROCESSING", listingId: null, resultVersion: null, errorCode: null, errorStatus: null, snapshot: null, replayUntil: new Date(Date.now() + 86400000) }));
            await runner.startTransaction();
            try {
                await this.actor(runner.manager, actorId);
                const dto = await action(runner.manager);
                await runner.manager.getRepository(ListingMutation).update(attempt.id, { state: "SUCCEEDED", listingId: dto.id, resultVersion: dto.version, snapshot: dto });
                await runner.commitTransaction();
                return { listing: dto, replayed: false };
            }
            catch (error) {
                await runner.rollbackTransaction();
                if (error instanceof AuthError && error.status < 500)
                    await repo.update(attempt.id, { state: "FAILED", errorCode: error.code, errorStatus: error.status });
                throw error;
            }
        }
        finally {
            try {
                if (locked)
                    await runner.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", [actorId + ":" + key]);
            }
            finally {
                await runner.release();
            }
        }
    }
    private async lookups(m: EntityManager, input: CreateListingInput) { if (!await m.getRepository(ListingCategory).existsBy({ id: input.categoryId }) || !await m.getRepository(Area).existsBy({ id: input.areaId }))
        throw new AuthError(400, "VALIDATION_ERROR"); }
    private fields(input: CreateListingInput) { return { title: input.title, description: input.description, categoryId: input.categoryId, areaId: input.areaId, price: input.type === "SELL" ? input.price : null, budget: input.type === "BUY" ? input.budget : null, condition: input.type !== "BUY" ? input.condition : null, exchangeWanted: input.type === "EXCHANGE" ? input.exchangeWanted : null }; }
    async create(actorId: string, key: string, input: CreateListingInput) {
        const result = await this.mutate(actorId, key, "CREATE", "POST:/listings", input, async (m) => {
            await this.lookups(m, input);
            const row = await m.getRepository(Listing).save(m.getRepository(Listing).create({ ...this.fields(input), ownerId: actorId, type: input.type, status: "OPEN", completion: null, removalActor: null, priorStatus: null, version: 1 }));
            await this.media.attach(m, actorId, input.mediaIds, row.id);
            for (const [position, mediaId] of input.mediaIds.entries())
                await m.getRepository(ListingImage).save({ listingId: row.id, mediaId, position });
            await recordNotification(m, {
                recipientId: actorId,
                type: "LISTING_CREATED",
                category: "LISTING",
                listingId: row.id,
                title: "Tin đăng đã được hiển thị",
                body: `Tin "${row.title}" của bạn đã được đăng thành công.`,
            });
            return this.read(actorId, row.id, m);
        });
        if (!result.replayed) {
            const listing = result.listing as { id: string; title: string };
            void sendExpoPush(this.source, actorId, {
                title: "Tin đăng đã được hiển thị",
                body: `Tin "${listing.title}" của bạn đã được đăng thành công.`,
                data: { category: "LISTING", type: "LISTING_CREATED", listingId: listing.id },
            });
        }
        return result;
    }
    private async editable(m: EntityManager, actorId: string, id: string, version: number) { const row = await m.getRepository(Listing).findOne({ where: { id, ownerId: actorId }, lock: { mode: "pessimistic_write" } }); if (!row)
        throw new AuthError(404, "NOT_FOUND"); if (row.version !== version)
        throw new AuthError(409, "VERSION_CONFLICT"); return row; }
    async update(actorId: string, id: string, key: string, input: UpdateListingInput) {
        const result = await this.mutate(actorId, key, "UPDATE", "PUT:/me/listings/" + id, input, async (m) => {
            const row = await this.editable(m, actorId, id, input.expectedVersion);
            if (row.status !== "OPEN")
                throw new AuthError(409, "INVALID_TRANSITION");
            if (row.type !== input.type)
                throw new AuthError(400, "VALIDATION_ERROR");
            await this.lookups(m, input);
            const images = await m.getRepository(ListingImage).find({ where: { listingId: id } });
            const previous = images.map(i => i.mediaId);
            const added = input.mediaIds.filter(i => !previous.includes(i)), removed = previous.filter(i => !input.mediaIds.includes(i));
            await this.media.attach(m, actorId, added, id);
            await m.getRepository(ListingImage).delete({ listingId: id });
            await this.media.detach(m, actorId, removed, id);
            for (const [position, mediaId] of input.mediaIds.entries())
                await m.getRepository(ListingImage).save({ listingId: id, mediaId, position });
            await m.getRepository(Listing).update(id, { ...this.fields(input), version: row.version + 1 });
            await recordNotification(m, {
                recipientId: actorId,
                type: "LISTING_UPDATED",
                category: "LISTING",
                listingId: id,
                title: "Tin đăng đã được cập nhật",
                body: `Các thay đổi trên tin "${input.title}" đã được lưu.`,
            });
            return this.read(actorId, id, m);
        });
        if (!result.replayed) {
            const listing = result.listing as { id: string; title: string };
            void sendExpoPush(this.source, actorId, {
                title: "Tin đăng đã được cập nhật",
                body: `Các thay đổi trên tin "${listing.title}" đã được lưu.`,
                data: { category: "LISTING", type: "LISTING_UPDATED", listingId: id },
            });
        }
        // Cleanup only after the listing transaction has committed. Provider failure cannot undo saved data.
        try { await this.cleanupDetached(actorId); } catch { /* Durable cleanup intents remain for the operator retry command. */ }
        return result;
    }
    private async cleanupDetached(actorId: string) { const rows = await this.source.getRepository(ListingMedia).find({ where: { ownerId: actorId, state: "DELETING" }, take: 32 }); for (const row of rows)
        await this.media.cleanupOne(row.id); }
    async transition(actorId: string, id: string, key: string, input: {
        action: "COMPLETE" | "CLOSE" | "REMOVE";
        expectedVersion: number;
    }) {
        const result = await this.mutate(actorId, key, "TRANSITION", "POST:/me/listings/" + id + "/transitions", input, async (m) => {
            const row = await this.editable(m, actorId, id, input.expectedVersion);
            if (row.status === "REMOVED" || (row.status !== "OPEN" && input.action !== "REMOVE"))
                throw new AuthError(409, "INVALID_TRANSITION");
            const status = input.action === "COMPLETE" ? "COMPLETED" : input.action === "CLOSE" ? "CLOSED" : "REMOVED";
            const completion = input.action === "COMPLETE" ? row.type === "SELL" ? "SOLD" : row.type === "BUY" ? "FOUND" : "EXCHANGED" : null;
            await m.getRepository(Listing).update(id, { status, completion, removalActor: input.action === "REMOVE" ? "OWNER" : null, priorStatus: input.action === "REMOVE" ? row.status : null, version: row.version + 1 });
            const notifType = input.action === "COMPLETE" ? "LISTING_COMPLETED" : input.action === "CLOSE" ? "LISTING_CLOSED" : "LISTING_REMOVED";
            const notifTitle = input.action === "COMPLETE" ? "Tin đăng đã hoàn tất" : input.action === "CLOSE" ? "Tin đăng đã được đóng" : "Tin đăng đã được gỡ";
            const notifBody = input.action === "COMPLETE"
                ? `Tin "${row.title}" đã chuyển sang trạng thái hoàn tất.`
                : input.action === "CLOSE"
                    ? `Tin "${row.title}" đã tạm ẩn khỏi danh sách hiển thị.`
                    : `Tin "${row.title}" đã được gỡ khỏi danh sách công khai.`;
            await recordNotification(m, {
                recipientId: actorId,
                type: notifType,
                category: "LISTING",
                listingId: id,
                title: notifTitle,
                body: notifBody,
            });
            return this.read(actorId, id, m);
        });
        if (!result.replayed) {
            const listing = result.listing as { id: string; title: string };
            const notifType = input.action === "COMPLETE" ? "LISTING_COMPLETED" : input.action === "CLOSE" ? "LISTING_CLOSED" : "LISTING_REMOVED";
            const notifTitle = input.action === "COMPLETE" ? "Tin đăng đã hoàn tất" : input.action === "CLOSE" ? "Tin đăng đã được đóng" : "Tin đăng đã được gỡ";
            void sendExpoPush(this.source, actorId, {
                title: notifTitle,
                body: `Tin "${listing.title}" đã được cập nhật trạng thái.`,
                data: { category: "LISTING", type: notifType, listingId: id },
            });
        }
        return result;
    }
}
