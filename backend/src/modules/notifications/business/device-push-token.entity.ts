import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";

export type PushPlatform = "android" | "ios" | "web";

@Entity({ name: "DevicePushToken" })
@Index("IDX_DevicePushToken_account", ["accountId"])
@Index("UQ_DevicePushToken_token", ["token"], { unique: true })
export class DevicePushToken {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  accountId!: string;

  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account!: Account;

  @Column({ type: "varchar", length: 255 })
  token!: string;

  @Column({ type: "varchar", length: 16 })
  platform!: PushPlatform;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
