import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { Account } from "../../accounts/business/account.entity";

@Entity({ name: "NotificationPreference" })
export class NotificationPreference {
  @PrimaryColumn({ type: "uuid" })
  accountId!: string;

  @OneToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account!: Account;

  @Column({ type: "boolean", default: true })
  messages!: boolean;

  @Column({ type: "boolean", default: true })
  listings!: boolean;

  @Column({ type: "boolean", default: true })
  accountUpdates!: boolean;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
