import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Param, Post, Put, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import type { SessionActor } from "../../auth/business/session-actor";
import { CurrentActor } from "../../auth/presentation/access.decorators";
import { ModerationService } from "../business/moderation.service";
import { blockParamsSchema, blockQuerySchema, createReportSchema, emptySchema } from "./moderation-validation";

@Controller("api/v1")
export class ModerationController {
  constructor(@Inject(ModerationService) private readonly moderation: ModerationService) {}

  @Post("reports")
  @Header("Cache-Control", "no-store")
  async report(
    @CurrentActor() actor: SessionActor, @Body() body: unknown, @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    emptySchema.parse(query);
    const { created, report } = await this.moderation.report(actor.account.id, createReportSchema.parse(body));
    reply.code(created ? 201 : 200);
    return { report };
  }

  @Get("me/blocks")
  @Header("Cache-Control", "no-store")
  blocks(@CurrentActor() actor: SessionActor, @Query() query: unknown) {
    return this.moderation.blocks(actor.account.id, blockQuerySchema.parse(query));
  }

  @Put("me/blocks/:accountId")
  @Header("Cache-Control", "no-store")
  async block(
    @CurrentActor() actor: SessionActor, @Param() params: unknown, @Body() body: unknown, @Query() query: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    emptySchema.parse(query);
    emptySchema.optional().parse(body);
    const { accountId } = blockParamsSchema.parse(params);
    const { created, block } = await this.moderation.block(actor.account.id, accountId);
    reply.code(created ? 201 : 200);
    return { block };
  }

  @Delete("me/blocks/:accountId")
  @Header("Cache-Control", "no-store")
  @HttpCode(204)
  async unblock(@CurrentActor() actor: SessionActor, @Param() params: unknown, @Body() body: unknown, @Query() query: unknown) {
    emptySchema.parse(query);
    emptySchema.optional().parse(body);
    const { accountId } = blockParamsSchema.parse(params);
    await this.moderation.unblock(actor.account.id, accountId);
  }
}
