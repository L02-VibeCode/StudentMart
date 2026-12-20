import type { EntityManager } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import type { MessageSentHook, SentMessage } from "../../chat/business/chat-ports";
import { Listing } from "../../listings/business/listing.entity";
import { Notification } from "./notification.entity";
import { sendExpoPush } from "./notification-publisher";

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
    const sender = await em.getRepository(Account).findOne({
      where: { id: message.senderId },
      select: { displayName: true },
    });
    const listing = await em.getRepository(Listing).findOne({
      where: { id: message.listingId },
      select: { title: true },
    });
    const source = em.connection;
    const title = `${sender?.displayName ?? "Thành viên StudentMart"} đã gửi tin nhắn mới`;
    const body = listing?.title ? `Tin đăng: ${listing.title}` : "Mở StudentMart để xem tin nhắn.";
    setImmediate(() => {
      void sendExpoPush(source, message.recipientId, {
        title,
        body,
        data: {
          category: "MESSAGE",
          type: "NEW_MESSAGE",
          conversationId: message.conversationId,
          listingId: message.listingId,
        },
      });
    });
  }
}
