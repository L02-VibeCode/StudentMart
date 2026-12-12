import { Body, Controller, Get, Headers, Inject, Param, Post, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import type { SessionActor } from "../../auth/business/session-actor";
import { CurrentActor, RequireAccess, type AccessPolicy } from "../../auth/presentation/access.decorators";
import { ChatService } from "../business/chat.service";
import { ConversationAccess } from "../business/conversation-access";
import { chatUuid, createConversationSchema, inboxQuerySchema, markReadSchema, messageQuerySchema, sendMessageSchema } from "./chat-validation";

const MEMBER: AccessPolicy = { kind: "conversationMember", resolver: ConversationAccess, resourceParam: "conversationId" };

// Member policy goes on each method: a class-level policy would 403 the inbox and create routes.
@Controller("api/v1/conversations")
export class ChatController {
  constructor(@Inject(ChatService) private readonly chat: ChatService) {}

  @Post()
  async open(@CurrentActor() actor: SessionActor, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    const { listingId } = createConversationSchema.parse(body);
    const result = await this.chat.open(actor.account.id, listingId);
    reply.code(result.created ? 201 : 200);
    return { conversation: result.conversation };
  }

  @Get()
  async inbox(@CurrentActor() actor: SessionActor, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.chat.inbox(actor.account.id, inboxQuerySchema.parse(query));
  }

  @Get("unread-count")
  async unreadCount(@CurrentActor() actor: SessionActor, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.chat.unreadTotal(actor.account.id);
  }

  @Get(":conversationId")
  @RequireAccess(MEMBER)
  async read(@CurrentActor() actor: SessionActor, @Param("conversationId") id: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return { conversation: await this.chat.conversation(actor.account.id, chatUuid.parse(id)) };
  }

  @Get(":conversationId/messages")
  @RequireAccess(MEMBER)
  async messages(@CurrentActor() actor: SessionActor, @Param("conversationId") id: unknown, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.chat.messages(actor.account.id, chatUuid.parse(id), messageQuerySchema.parse(query));
  }

  @Post(":conversationId/messages")
  @RequireAccess(MEMBER)
  async send(
    @CurrentActor() actor: SessionActor,
    @Param("conversationId") id: unknown,
    @Headers("idempotency-key") key: unknown,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    const conversationId = chatUuid.parse(id);
    const clientMessageId = chatUuid.parse(key);
    const { text } = sendMessageSchema.parse(body);
    const result = await this.chat.send(actor.account.id, conversationId, clientMessageId, text);
    reply.header("Idempotency-Replayed", String(result.replayed));
    return { message: result.message };
  }

  @Post(":conversationId/read")
  @RequireAccess(MEMBER)
  async markRead(@CurrentActor() actor: SessionActor, @Param("conversationId") id: unknown, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    const { seq } = markReadSchema.parse(body);
    const result = await this.chat.markRead(actor.account.id, chatUuid.parse(id), seq);
    reply.code(200);
    return result;
  }
}
