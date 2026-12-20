import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotificationPreference1797790000000 implements MigrationInterface {
  name = "AddNotificationPreference1797790000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "NotificationPreference" (
        "accountId" uuid NOT NULL,
        "messages" boolean NOT NULL DEFAULT true,
        "listings" boolean NOT NULL DEFAULT true,
        "accountUpdates" boolean NOT NULL DEFAULT true,
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_NotificationPreference_accountId" PRIMARY KEY ("accountId"),
        CONSTRAINT "FK_NotificationPreference_account" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "NotificationPreference"`);
  }
}
