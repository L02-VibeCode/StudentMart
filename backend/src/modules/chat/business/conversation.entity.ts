import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { Listing } from "../../listings/business/listing.entity";

export type ConversationRole = "OWNER" | "INITIATOR";

@Entity({ name: "Conversation" })
@Index("UQ_Conversation_listing_initiator", ["listingId", "initiatorId"], { unique: true })
@Check("CHK_Conversation_distinct_members", '"ownerId" <> "initiatorId"')
export class Conversation {
  @PrimaryGeneratedColumn("uuid")
  id!: string;
  @Column({ type: "uuid" })
  listingId!: string;
  @ManyToOne(() => Listing, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "listingId" })
  listing!: Listing;
  @Column({ type: "uuid" })
  ownerId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "ownerId" })
  owner!: Account;
  @Column({ type: "uuid" })
  initiatorId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "initiatorId" })
  initiator!: Account;
  @Column({ type: "integer", default: 0 })
  lastSeq!: number;
  @Column({ type: "timestamptz", nullable: true })
  lastMessageAt!: Date | null;
  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}

@Entity({ name: "ConversationParticipant" })
@Index("IDX_ConversationParticipant_account", ["accountId"])
@Check("CHK_ConversationParticipant_role", `"role" IN ('OWNER', 'INITIATOR')`)
export class ConversationParticipant {
  @PrimaryColumn({ type: "uuid" })
  conversationId!: string;
  @ManyToOne(() => Conversation, { onDelete: "CASCADE" })
  @JoinColumn({ name: "conversationId" })
  conversation!: Conversation;
  @PrimaryColumn({ type: "uuid" })
  accountId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "accountId" })
  account!: Account;
  @Column({ type: "varchar", length: 16 })
  role!: ConversationRole;
  @Column({ type: "integer", default: 0 })
  lastReadSeq!: number;
}

@Entity({ name: "ChatMessage" })
@Index("UQ_ChatMessage_conversation_seq", ["conversationId", "seq"], { unique: true })
@Index("UQ_ChatMessage_sender_client", ["conversationId", "senderId", "clientMessageId"], { unique: true })
export class ChatMessage {
  @PrimaryGeneratedColumn("uuid")
  id!: string;
  @Column({ type: "uuid" })
  conversationId!: string;
  @ManyToOne(() => Conversation, { onDelete: "CASCADE" })
  @JoinColumn({ name: "conversationId" })
  conversation!: Conversation;
  @Column({ type: "integer" })
  seq!: number;
  @Column({ type: "uuid" })
  senderId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "senderId" })
  sender!: Account;
  @Column({ type: "varchar", length: 2000 })
  text!: string;
  @Column({ type: "uuid" })
  clientMessageId!: string;
  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
