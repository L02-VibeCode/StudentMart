import type { EntityManager } from "typeorm";
import type { MessageSentHook, SentMessage } from "../../chat/business/chat-ports";
import { Notification } from "./notification.entity";

export class NewMessageNotificationHook implements MessageSentHook {
  async onMessageSent(em: EntityManager, message: SentMessage): Promise<void> {
    await em.insert(Notification, {
      recipientId: message.recipientId,
      type: "NEW_MESSAGE",
      category: "MESSAGE",
      conversationId: message.conversationId,
      messageId: message.id,
      listingId: message.listingId,
      actorId: message.senderId,
      seq: message.seq,
      createdAt: message.createdAt,
    });
  }
}
