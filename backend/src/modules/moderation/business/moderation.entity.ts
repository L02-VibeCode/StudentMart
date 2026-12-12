import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { Listing } from "../../listings/business/listing.entity";

export const reportReasons = ["SCAM", "PROHIBITED_ITEM", "MISLEADING", "INAPPROPRIATE", "HARASSMENT", "SPAM", "OTHER"] as const;

@Entity({ name: "AccountBlock" })
@Check("CHK_AccountBlock_distinct", '"blockerId" <> "blockedId"')
@Index("IDX_AccountBlock_blocked", ["blockedId"])
// TypeORM omits DESC for createdAt and blockedId when generating PostgreSQL indexes.
@Index("IDX_AccountBlock_page", ["blockerId", "createdAt", "blockedId"])
export class AccountBlock {
  @PrimaryColumn({ type: "uuid" })
  blockerId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "blockerId" })
  blocker!: Account;

  @PrimaryColumn({ type: "uuid" })
  blockedId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "blockedId" })
  blocked!: Account;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

@Entity({ name: "Report" })
@Check("CHK_Report_type", `"targetType" IN ('LISTING', 'ACCOUNT')`)
@Check("CHK_Report_target", `("targetType" = 'LISTING' AND "targetListingId" IS NOT NULL AND "targetAccountId" IS NULL)
  OR ("targetType" = 'ACCOUNT' AND "targetAccountId" IS NOT NULL AND "targetListingId" IS NULL)`)
@Check("CHK_Report_reason", `"reason" IN ('${reportReasons.join("', '")}')`)
@Index("UQ_Report_pending_listing", ["reporterId", "targetListingId"], {
  unique: true, where: `"status" = 'PENDING' AND "targetListingId" IS NOT NULL`,
})
@Index("UQ_Report_pending_account", ["reporterId", "targetAccountId"], {
  unique: true, where: `"status" = 'PENDING' AND "targetAccountId" IS NOT NULL`,
})
export class Report {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  reporterId!: string;
  @ManyToOne(() => Account, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "reporterId" })
  reporter!: Account;

  @Column({ type: "varchar", length: 16 })
  targetType!: "LISTING" | "ACCOUNT";

  @Column({ type: "uuid", nullable: true })
  targetListingId!: string | null;
  @ManyToOne(() => Listing, { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "targetListingId" })
  targetListing!: Listing | null;

  @Column({ type: "uuid", nullable: true })
  targetAccountId!: string | null;
  @ManyToOne(() => Account, { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "targetAccountId" })
  targetAccount!: Account | null;

  @Column({ type: "varchar", length: 32 })
  reason!: typeof reportReasons[number];

  @Column({ type: "varchar", length: 1000, nullable: true })
  description!: string | null;

  @Column({ type: "varchar", length: 16, default: "PENDING" })
  status!: "PENDING";

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
