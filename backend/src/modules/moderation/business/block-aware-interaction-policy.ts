import type { EntityManager } from "typeorm";
import type { ChatInteractionPolicy } from "../../chat/business/chat-ports";
import { AccountBlock } from "./moderation.entity";

export class BlockAwareInteractionPolicy implements ChatInteractionPolicy {
  constructor(private readonly accountStatus: ChatInteractionPolicy) {}

  async canInteract(em: EntityManager, actorId: string, otherId: string): Promise<boolean> {
    if (!await this.accountStatus.canInteract(em, actorId, otherId)) return false;
    return !await em.existsBy(AccountBlock, [
      { blockerId: actorId, blockedId: otherId },
      { blockerId: otherId, blockedId: actorId },
    ]);
  }
}
