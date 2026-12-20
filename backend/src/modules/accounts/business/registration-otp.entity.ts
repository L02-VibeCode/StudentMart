import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export type RegistrationOtpStatus =
  | "SENDING"
  | "SENT"
  | "VERIFIED"
  | "EXPIRED"
  | "LOCKED"
  | "SUPERSEDED"
  | "SEND_FAILED";

@Entity({ name: "RegistrationOtpChallenge" })
@Index("IDX_RegistrationOtpChallenge_email", ["email"])
export class RegistrationOtpChallenge {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 254 })
  email!: string;

  @Column({ name: "display_name", type: "varchar", length: 100 })
  displayName!: string;

  @Column({ name: "password_hash", type: "text", select: false })
  passwordHash!: string;

  @Column({ name: "code_hash", type: "varchar", length: 64, select: false })
  codeHash!: string;

  @Column({ type: "varchar", length: 16, default: "SENDING" })
  status!: RegistrationOtpStatus;

  @Column({ type: "integer", default: 0 })
  attempts!: number;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt!: Date;

  @Column({ name: "resend_available_at", type: "timestamptz" })
  resendAvailableAt!: Date;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
