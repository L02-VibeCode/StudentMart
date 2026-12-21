import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { PublicRoute } from "../../auth/presentation/access.decorators";
import { AnalyticsService } from "../business/analytics.service";

@Controller("api/v1/analytics")
export class AnalyticsController {
  constructor(@Inject(AnalyticsService) private readonly analytics: AnalyticsService) {}

  @Post("events")
  @HttpCode(202)
  @PublicRoute()
  async ingest(
    @Body() body: unknown,
    @Headers("authorization") authorization: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    const accountId = await this.analytics.resolveAccountId(authorization);
    return this.analytics.ingest(body, accountId);
  }

  @Get("summary")
  @HttpCode(200)
  @PublicRoute()
  async summary(
    @Query("days") days: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    return { summary: await this.analytics.summary(days) };
  }
}
