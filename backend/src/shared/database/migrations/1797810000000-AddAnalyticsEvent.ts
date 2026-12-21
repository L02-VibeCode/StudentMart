import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddAnalyticsEvent1797810000000 implements MigrationInterface {
  name = "AddAnalyticsEvent1797810000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "AnalyticsEvent" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "sessionId" character varying(64) NOT NULL,
        "accountId" uuid,
        "category" character varying(24) NOT NULL,
        "eventName" character varying(64) NOT NULL,
        "screen" character varying(64),
        "platform" character varying(16) NOT NULL,
        "appVersion" character varying(32),
        "durationMs" integer,
        "statusCode" integer,
        "errorCode" character varying(64),
        "metadata" jsonb,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_AnalyticsEvent_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_AnalyticsEvent_category" CHECK ("category" IN ('INTERACTION','RELIABILITY','PERFORMANCE')),
        CONSTRAINT "CHK_AnalyticsEvent_platform" CHECK ("platform" IN ('android','ios','web','backend'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_AnalyticsEvent_createdAt" ON "AnalyticsEvent" ("createdAt" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_AnalyticsEvent_category_name_createdAt"
      ON "AnalyticsEvent" ("category", "eventName", "createdAt" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_AnalyticsEvent_category_name_createdAt"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_AnalyticsEvent_createdAt"`);
    await queryRunner.query(`DROP TABLE "AnalyticsEvent"`);
  }
}
