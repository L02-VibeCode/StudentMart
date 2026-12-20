import type { MigrationInterface, QueryRunner } from "typeorm";

export class ExpandNotificationsAndPushTokens1797780000000 implements MigrationInterface {
  name = "ExpandNotificationsAndPushTokens1797780000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "FK_e32ec4edc4d7890facfb6a793d7"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_type"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_seq"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_distinct_members"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_message_category"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_Notification_recipient_message"`);

    await queryRunner.query(`ALTER TABLE "Notification" ALTER COLUMN "conversationId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "Notification" ALTER COLUMN "messageId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "Notification" ALTER COLUMN "listingId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "Notification" ALTER COLUMN "actorId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "Notification" ALTER COLUMN "seq" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "title" character varying(160)`);
    await queryRunner.query(`ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "body" character varying(300)`);

    await queryRunner.query(
      `ALTER TABLE "Notification" ADD CONSTRAINT "FK_Notification_recipient_account" FOREIGN KEY ("recipientId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_Notification_recipient_message" ON "Notification" ("recipientId", "messageId") WHERE "messageId" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Notification" ADD CONSTRAINT "CHK_Notification_type" CHECK ("type" IN ('NEW_MESSAGE','LISTING_CREATED','LISTING_UPDATED','LISTING_CLOSED','LISTING_COMPLETED','LISTING_REMOVED','PROFILE_UPDATED','AVATAR_UPDATED','SCHOOL_VERIFIED'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "Notification" ADD CONSTRAINT "CHK_Notification_seq" CHECK ("seq" IS NULL OR "seq" >= 1)`,
    );

    await queryRunner.query(`
      CREATE TABLE "DevicePushToken" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "accountId" uuid NOT NULL,
        "token" character varying(255) NOT NULL,
        "platform" character varying(16) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_DevicePushToken_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_DevicePushToken_account" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_DevicePushToken_account" ON "DevicePushToken" ("accountId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_DevicePushToken_token" ON "DevicePushToken" ("token")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_DevicePushToken_token"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_DevicePushToken_account"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "DevicePushToken"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_seq"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_Notification_recipient_message"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "FK_Notification_recipient_account"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP COLUMN IF EXISTS "body"`);
    await queryRunner.query(`ALTER TABLE "Notification" DROP COLUMN IF EXISTS "title"`);
  }
}
