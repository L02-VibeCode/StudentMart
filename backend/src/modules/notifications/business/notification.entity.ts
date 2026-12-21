import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { ChatMessage } from "../../chat/business/conversation.entity";

export type NotificationCategory = "MESSAGE" | "LISTING" | "ACCOUNT";

export type NotificationType =
  | "NEW_MESSAGE"
  | "LISTING_CREATED"
  | "LISTING_UPDATED"
  | "LISTING_CLOSED"
  | "LISTING_COMPLETED"
  | "LISTING_REMOVED"
  | "PROFILE_UPDATED"
  | "AVATAR_UPDATED"
  | "SCHOOL_VERIFIED"
  | "PASSWORD_CHANGED";

@Entity({ name: "Notification" })
@Index("UQ_Notification_recipient_message", ["recipientId", "messageId"], {
  unique: true,
  where: '"messageId" IS NOT NULL',
})
@Index("IDX_Notification_recipient_page", ["recipientId", "createdAt", "id"])
@Index("IDX_Notification_unread", ["recipientId"], { where: '"readAt" IS NULL' })
@Check(
  "CHK_Notification_type",
  `"type" IN ('NEW_MESSAGE','LISTING_CREATED','LISTING_UPDATED','LISTING_CLOSED','LISTING_COMPLETED','LISTING_REMOVED','PROFILE_UPDATED','AVATAR_UPDATED','SCHOOL_VERIFIED','PASSWORD_CHANGED')`,
)
@Check("CHK_Notification_category", `"category" IN ('MESSAGE', 'LISTING', 'ACCOUNT')`)
@Check("CHK_Notification_seq", '"seq" IS NULL OR "seq" >= 1')
export class Notification {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  recipientId!: string;

  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "recipientId" })
  recipientAccount!: Account;

  @Column({ type: "varchar", length: 32 })
  type!: NotificationType;

  @Column({ type: "varchar", length: 16 })
  category!: NotificationCategory;

  @Column({ type: "uuid", nullable: true })
  conversationId!: string | null;

  @Column({ type: "uuid", nullable: true })
  messageId!: string | null;

  @ManyToOne(() => ChatMessage, { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "messageId" })
  message!: ChatMessage | null;

  @Column({ type: "uuid", nullable: true })
  listingId!: string | null;

  @Column({ type: "uuid", nullable: true })
  actorId!: string | null;

  @Column({ type: "integer", nullable: true })
  seq!: number | null;

  @Column({ type: "varchar", length: 160, nullable: true })
  title!: string | null;

  @Column({ type: "varchar", length: 300, nullable: true })
  body!: string | null;

  @Column({ type: "timestamptz", nullable: true })
  readAt!: Date | null;

  @Column({ type: "timestamptz" })
  createdAt!: Date;
}
