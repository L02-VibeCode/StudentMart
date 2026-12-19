import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { NewMessageNotificationHook } from "../notifications/business/new-message-notification-hook";
import { AccountStatusInteractionPolicy, CHAT_INTERACTION_POLICY, MESSAGE_SENT_HOOKS, type ChatInteractionPolicy, type MessageSentHook } from "./business/chat-ports";
import { BlockAwareInteractionPolicy } from "../moderation/business/block-aware-interaction-policy";
import { ChatService } from "./business/chat.service";
import { ConversationAccess } from "./business/conversation-access";
import { ChatController } from "./presentation/chat.controller";

@Module({})
export class ChatModule {
  static register(config: AppConfig): DynamicModule {
    if (!config.AUTH_RATE_LIMIT_SECRET) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting chat");
    return {
      module: ChatModule,
      controllers: [ChatController],
      providers: [
        { provide: CHAT_INTERACTION_POLICY, useFactory: () => new BlockAwareInteractionPolicy(new AccountStatusInteractionPolicy()) },
        { provide: MESSAGE_SENT_HOOKS, useValue: [new NewMessageNotificationHook()] },
        { provide: ConversationAccess, inject: [DataSource], useFactory: (source: DataSource) => new ConversationAccess(source) },
        {
          provide: ChatService,
          inject: [DataSource, CHAT_INTERACTION_POLICY, MESSAGE_SENT_HOOKS],
          useFactory: (source: DataSource, policy: ChatInteractionPolicy, hooks: MessageSentHook[]) =>
            new ChatService(source, policy, hooks, config.AUTH_RATE_LIMIT_SECRET!),
        },
      ],
      exports: [CHAT_INTERACTION_POLICY, MESSAGE_SENT_HOOKS],
    };
  }
}
