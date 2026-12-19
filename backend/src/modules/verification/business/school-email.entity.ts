import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToOne, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { School } from "../../accounts/business/catalog.entity";

@Entity({ name: "SchoolEmailDomain" })
@Check("CHK_SchoolEmailDomain_domain", `domain = lower(domain) AND domain <> '' AND domain !~ '[[:space:]]'`)
export class SchoolEmailDomain {
  @PrimaryColumn({ type: "varchar", length: 253 })
  domain!: string;
  @Column({ type: "uuid" })
  schoolId!: string;
  @ManyToOne(() => School, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "schoolId" })
  school!: School;
  @Column({ type: "boolean", default: true })
  active!: boolean;
  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

export const VERIFIED_EMAIL_INDEX = "UQ_SchoolEmailVerification_verified_email";

@Entity({ name: "SchoolEmailVerification" })
@Check("CHK_SchoolEmailVerification_version", '"emailVersion" >= 0')
@Check("CHK_SchoolEmailVerification_status", `("verifiedAt" IS NULL AND "schoolId" IS NULL) OR
  ("verifiedAt" IS NOT NULL AND "schoolId" IS NOT NULL AND email IS NOT NULL)`)
@Index(VERIFIED_EMAIL_INDEX, ["email"], { unique: true, where: '"verifiedAt" IS NOT NULL' })
export class SchoolEmailVerification {
  @PrimaryColumn({ type: "uuid" })
  accountId!: string;
  @OneToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account!: Account;
  @Column({ type: "varchar", length: 254, nullable: true })
  email!: string | null;
  @Column({ type: "integer", default: 0 })
  emailVersion!: number;
  @Column({ type: "uuid", nullable: true })
  schoolId!: string | null;
  @ManyToOne(() => School, { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "schoolId" })
  school!: School | null;
  @Column({ type: "timestamptz", nullable: true })
  verifiedAt!: Date | null;
  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}

export type OtpStatus = "SENDING" | "PENDING" | "CONSUMED" | "SUPERSEDED" | "LOCKED" | "FAILED";

@Entity({ name: "SchoolEmailOtp" })
@Check("CHK_SchoolEmailOtp_status", `status IN ('SENDING','PENDING','CONSUMED','SUPERSEDED','LOCKED','FAILED')`)
@Check("CHK_SchoolEmailOtp_attempts", "attempts >= 0")
@Check("CHK_SchoolEmailOtp_expiry", '"expiresAt" > "createdAt"')
@Index("UQ_SchoolEmailOtp_active", ["accountId"], { unique: true, where: `status IN ('SENDING','PENDING')` })
@Index("IDX_SchoolEmailOtp_account_created", ["accountId", "createdAt"])
@Index("IDX_SchoolEmailOtp_email_created", ["email", "createdAt"])
export class SchoolEmailOtp {
  @PrimaryColumn({ type: "uuid" })
  id!: string;
  @Column({ type: "uuid" })
  accountId!: string;
  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account!: Account;
  @Column({ type: "varchar", length: 254 })
  email!: string;
  @Column({ type: "integer" })
  emailVersion!: number;
  @Column({ type: "char", length: 64, select: false })
  codeHash!: string;
  @Column({ type: "varchar", length: 16 })
  status!: OtpStatus;
  @Column({ type: "integer", default: 0 })
  attempts!: number;
  @Column({ type: "timestamptz" })
  createdAt!: Date;
  @Column({ type: "timestamptz" })
  expiresAt!: Date;
  @Column({ type: "timestamptz", nullable: true })
  sentAt!: Date | null;
}
