import type { DataSource } from "typeorm";
import type { ResourceAccessResolver } from "../../auth/business/resource-access";
import { ConversationParticipant } from "./conversation.entity";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ConversationAccess implements ResourceAccessResolver {
  constructor(private readonly source: DataSource) {}

  async isConversationMember(resourceId: string, accountId: string): Promise<boolean> {
    // Postgres rejects malformed uuid literals with a 500, so never query them.
    if (!UUID.test(resourceId)) return false;
    return this.source.getRepository(ConversationParticipant)
      .existsBy({ conversationId: resourceId.toLowerCase(), accountId });
  }
}
