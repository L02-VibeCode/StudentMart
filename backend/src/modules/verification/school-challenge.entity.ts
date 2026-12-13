import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { Account } from "../accounts/business/account.entity";
import { School } from "../accounts/business/catalog.entity";

@Entity({ name: "SchoolEmailChallenge" })
export class SchoolEmailChallenge {
  @PrimaryColumn("uuid") accountId!: string;
  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" }) account!: Account;
  @Column("uuid") schoolId!: string;
  @ManyToOne(() => School, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "schoolId" }) school!: School;
  @Column("varchar", { length: 254 }) email!: string;
  @Column("varchar", { length: 64, select: false }) codeHash!: string;
  @Column("integer") attempts!: number;
  @Column("timestamptz") expiresAt!: Date;
  @Column("timestamptz") lastSentAt!: Date;
  @Column("timestamptz") windowStartedAt!: Date;
  @Column("integer") sendCount!: number;
  @Column("timestamptz", { nullable: true }) consumedAt!: Date | null;
}
