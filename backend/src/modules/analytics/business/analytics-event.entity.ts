import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export type AnalyticsCategory = "INTERACTION" | "RELIABILITY" | "PERFORMANCE";
export type AnalyticsPlatform = "android" | "ios" | "web" | "backend";

@Entity({ name: "AnalyticsEvent" })
@Index("IDX_AnalyticsEvent_createdAt", ["createdAt"])
@Index("IDX_AnalyticsEvent_category_name_createdAt", ["category", "eventName", "createdAt"])
export class AnalyticsEvent {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 64 })
  sessionId!: string;

  @Column({ type: "uuid", nullable: true })
  accountId!: string | null;

  @Column({ type: "varchar", length: 24 })
  category!: AnalyticsCategory;

  @Column({ type: "varchar", length: 64 })
  eventName!: string;

  @Column({ type: "varchar", length: 64, nullable: true })
  screen!: string | null;

  @Column({ type: "varchar", length: 16 })
  platform!: AnalyticsPlatform;

  @Column({ type: "varchar", length: 32, nullable: true })
  appVersion!: string | null;

  @Column({ type: "integer", nullable: true })
  durationMs!: number | null;

  @Column({ type: "integer", nullable: true })
  statusCode!: number | null;

  @Column({ type: "varchar", length: 64, nullable: true })
  errorCode!: string | null;

  @Column({ type: "jsonb", nullable: true })
  metadata!: Record<string, string | number | boolean | null> | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
