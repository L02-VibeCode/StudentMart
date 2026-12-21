import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddPasswordResetOtpChallenge1797800000000 implements MigrationInterface {
  name = "AddPasswordResetOtpChallenge1797800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "PasswordResetOtpChallenge" (
        "id" uuid NOT NULL,
        "accountId" uuid NOT NULL,
        "email" character varying(254) NOT NULL,
        "codeHash" character varying(64) NOT NULL,
        "status" character varying(24) NOT NULL DEFAULT 'SENDING',
        "attempts" integer NOT NULL DEFAULT 0,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "resendAvailableAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_PasswordResetOtpChallenge_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_PasswordResetOtpChallenge_account" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_PasswordResetOtpChallenge_account_created"
      ON "PasswordResetOtpChallenge" ("accountId", "createdAt" DESC)
    `);
    await queryRunner.query(`
      ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_type"
    `);
    await queryRunner.query(`
      ALTER TABLE "Notification" ADD CONSTRAINT "CHK_Notification_type"
      CHECK ("type" IN ('NEW_MESSAGE','LISTING_CREATED','LISTING_UPDATED','LISTING_CLOSED','LISTING_COMPLETED','LISTING_REMOVED','PROFILE_UPDATED','AVATAR_UPDATED','SCHOOL_VERIFIED','PASSWORD_CHANGED'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "CHK_Notification_type"
    `);
    await queryRunner.query(`
      ALTER TABLE "Notification" ADD CONSTRAINT "CHK_Notification_type"
      CHECK ("type" IN ('NEW_MESSAGE','LISTING_CREATED','LISTING_UPDATED','LISTING_CLOSED','LISTING_COMPLETED','LISTING_REMOVED','PROFILE_UPDATED','AVATAR_UPDATED','SCHOOL_VERIFIED'))
    `);
    await queryRunner.query(`DROP INDEX "public"."IDX_PasswordResetOtpChallenge_account_created"`);
    await queryRunner.query(`DROP TABLE "PasswordResetOtpChallenge"`);
  }
}
