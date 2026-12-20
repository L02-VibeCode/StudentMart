import { Body, Controller, Get, Headers, Inject, Param, Post, Put, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { CurrentActor, PublicRoute } from "../../auth/presentation/access.decorators";
import type { SessionActor } from "../../auth/business/session-actor";
import { ListingService } from "../business/listing.service";
import { createListingSchema, listingUuid, updateListingSchema, transitionListingSchema, ownListingQuerySchema, publicListingQuerySchema } from "./listing-validation";
@Controller("api/v1")
export class ListingController {
    constructor(
    @Inject(ListingService)
    private readonly listings: ListingService) { }
    @PublicRoute()
    @Get("catalog/listing-categories")
    async categories(@Res({ passthrough: true }) reply: FastifyReply) {
        reply.header("Cache-Control", "no-store");
        return { items: await this.listings.categories() };
    }
    @PublicRoute()
    @Get("listings")
    async publicList(@Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
        reply.header("Cache-Control", "no-store");
        return this.listings.listPublic(publicListingQuerySchema.parse(query));
    }
    @PublicRoute()
    @Get("listings/:listingId")
    async publicRead(@Param("listingId") id: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
        reply.header("Cache-Control", "no-store");
        return { listing: await this.listings.readPublic(listingUuid.parse(id)) };
    }
    @Post("listings")
    async create(
    @CurrentActor()
    actor: SessionActor,
    @Headers("idempotency-key")
    key: unknown,
    @Body()
    body: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) { reply.header("Cache-Control", "no-store"); const result = await this.listings.create(actor.account.id, listingUuid.parse(key), createListingSchema.parse(body)); reply.header("Idempotency-Replayed", String(result.replayed)); return { listing: result.listing }; }
    @Get("me/listings")
    async list(
    @CurrentActor()
    actor: SessionActor,
    @Query()
    query: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) { reply.header("Cache-Control", "no-store"); return this.listings.list(actor.account.id, ownListingQuerySchema.parse(query)); }
    @Put("me/listings/:listingId")
    async update(
    @CurrentActor()
    actor: SessionActor,
    @Param("listingId")
    id: unknown,
    @Headers("idempotency-key")
    key: unknown,
    @Body()
    body: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) { reply.header("Cache-Control", "no-store"); const result = await this.listings.update(actor.account.id, listingUuid.parse(id), listingUuid.parse(key), updateListingSchema.parse(body)); reply.header("Idempotency-Replayed", String(result.replayed)); return { listing: result.listing }; }
    @Post("me/listings/:listingId/transitions")
    async transition(
    @CurrentActor()
    actor: SessionActor,
    @Param("listingId")
    id: unknown,
    @Headers("idempotency-key")
    key: unknown,
    @Body()
    body: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) { reply.header("Cache-Control", "no-store"); reply.code(200); const result = await this.listings.transition(actor.account.id, listingUuid.parse(id), listingUuid.parse(key), transitionListingSchema.parse(body)); reply.header("Idempotency-Replayed", String(result.replayed)); return { listing: result.listing }; }
    @Get("me/listings/:listingId")
    async read(
    @CurrentActor()
    actor: SessionActor,
    @Param("listingId")
    id: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) { reply.header("Cache-Control", "no-store"); return { listing: await this.listings.read(actor.account.id, listingUuid.parse(id)) }; }
    @Get("me/listing-submissions/:key")
    async status(
    @CurrentActor()
    actor: SessionActor,
    @Param("key")
    key: unknown,
    @Res({ passthrough: true })
    reply: FastifyReply) {
        reply.header("Cache-Control", "no-store");
        const submission = await this.listings.submission(actor.account.id, listingUuid.parse(key));
        if (submission.state === "PROCESSING")
            reply.header("Retry-After", "1");
        return { submission };
    }
}
