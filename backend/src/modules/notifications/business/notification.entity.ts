import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ChatMessage, ConversationParticipant } from "../../chat/business/conversation.entity";

export type NotificationCategory = "MESSAGE" | "LISTING" | "ACCOUNT";

@Entity({ name: "Notification" })
@Index("UQ_Notification_recipient_message", ["recipientId", "messageId"], { unique: true })
@Index("IDX_Notification_recipient_page", ["recipientId", "createdAt", "id"])
@Index("IDX_Notification_unread", ["recipientId"], { where: '"readAt" IS NULL' })
@Check("CHK_Notification_type", `"type" IN ('NEW_MESSAGE')`)
@Check("CHK_Notification_category", `"category" IN ('MESSAGE', 'LISTING', 'ACCOUNT')`)
@Check("CHK_Notification_message_category", `"type" <> 'NEW_MESSAGE' OR "category" = 'MESSAGE'`)
@Check("CHK_Notification_seq", '"seq" >= 1')
@Check("CHK_Notification_distinct_members", '"actorId" <> "recipientId"')
export class Notification {
  @PrimaryGeneratedColumn("uuid")
  id!: string;
  @Column({ type: "uuid" })
  recipientId!: string;
  @Column({ type: "varchar", length: 32 })
  type!: "NEW_MESSAGE";
  @Column({ type: "varchar", length: 16 })
  category!: NotificationCategory;
  @Column({ type: "uuid" })
  conversationId!: string;
  @ManyToOne(() => ConversationParticipant, { onDelete: "CASCADE" })
  @JoinColumn([
    { name: "conversationId", referencedColumnName: "conversationId" },
    { name: "recipientId", referencedColumnName: "accountId" },
  ])
  recipient!: ConversationParticipant;
  @Column({ type: "uuid" })
  messageId!: string;
  @ManyToOne(() => ChatMessage, { onDelete: "CASCADE" })
  @JoinColumn({ name: "messageId" })
  message!: ChatMessage;
  @Column({ type: "uuid" })
  listingId!: string;
  @Column({ type: "uuid" })
  actorId!: string;
  @Column({ type: "integer" })
  seq!: number;
  @Column({ type: "timestamptz", nullable: true })
  readAt!: Date | null;
  @Column({ type: "timestamptz" })
  createdAt!: Date;
}
