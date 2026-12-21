import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import { Account } from "../../accounts/business/account.entity";

export type PasswordResetOtpStatus =
  | "SENDING"
  | "SENT"
  | "SEND_FAILED"
  | "VERIFIED"
  | "SUPERSEDED"
  | "EXPIRED";

@Entity({ name: "PasswordResetOtpChallenge" })
export class PasswordResetOtpChallenge {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @Column({ type: "uuid" })
  accountId!: string;

  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account?: Account;

  @Column({ type: "varchar", length: 254 })
  email!: string;

  @Column({ type: "varchar", length: 64 })
  codeHash!: string;

  @Column({ type: "varchar", length: 24, default: "SENDING" })
  status!: PasswordResetOtpStatus;

  @Column({ type: "integer", default: 0 })
  attempts!: number;

  @Column({ type: "timestamptz" })
  expiresAt!: Date;

  @Column({ type: "timestamptz" })
  resendAvailableAt!: Date;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
