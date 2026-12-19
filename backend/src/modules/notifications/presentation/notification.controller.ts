import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post, Query } from "@nestjs/common";
import type { SessionActor } from "../../auth/business/session-actor";
import { CurrentActor } from "../../auth/presentation/access.decorators";
import { NotificationService } from "../business/notification.service";
import { emptySchema, notificationParamsSchema, notificationQuerySchema, readAllSchema } from "./notification-validation";

@Controller("api/v1/notifications")
export class NotificationController {
  constructor(@Inject(NotificationService) private readonly notifications: NotificationService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentActor() actor: SessionActor, @Query() query: unknown) {
    return this.notifications.list(actor.account.id, notificationQuerySchema.parse(query));
  }

  @Get("unread-count")
  @Header("Cache-Control", "no-store")
  unreadCount(@CurrentActor() actor: SessionActor, @Query() query: unknown) {
    emptySchema.parse(query);
    return this.notifications.unreadCount(actor.account.id);
  }

  @Post(":notificationId/read")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  markRead(@CurrentActor() actor: SessionActor, @Param() params: unknown, @Query() query: unknown, @Body() body: unknown) {
    emptySchema.parse(query);
    emptySchema.optional().parse(body);
    const { notificationId } = notificationParamsSchema.parse(params);
    return this.notifications.markRead(actor.account.id, notificationId);
  }

  @Post("read-all")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  readAll(@CurrentActor() actor: SessionActor, @Body() body: unknown, @Query() query: unknown) {
    emptySchema.parse(query);
    return this.notifications.readAll(actor.account.id, readAllSchema.parse(body).category);
  }
}
