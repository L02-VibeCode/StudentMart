import type { EntityManager } from "typeorm";
import { Account } from "../../accounts/business/account.entity";

export interface ChatInteractionPolicy {
  canInteract(em: EntityManager, actorId: string, otherId: string): Promise<boolean>;
}
export const CHAT_INTERACTION_POLICY = Symbol("studentmart.chat-interaction-policy");

export type SentMessage = Readonly<{
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  recipientId: string;
  listingId: string;
  createdAt: Date;
}>;

// Runs inside the send transaction: throwing rolls the message back.
export interface MessageSentHook {
  onMessageSent(em: EntityManager, message: SentMessage): Promise<void>;
}
export const MESSAGE_SENT_HOOKS = Symbol("studentmart.message-sent-hooks");

export class AccountStatusInteractionPolicy implements ChatInteractionPolicy {
  async canInteract(em: EntityManager, _actorId: string, otherId: string): Promise<boolean> {
    const other = await em.getRepository(Account).createQueryBuilder("a")
      .select("a.id").addSelect("a.loginDisabledAt").where("a.id = :id", { id: otherId }).getOne();
    return Boolean(other) && !other!.loginDisabledAt;
  }
}
