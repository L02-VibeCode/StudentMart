import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddRegistrationOtpChallenge1797750000000 implements MigrationInterface {
  name = "AddRegistrationOtpChallenge1797750000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "RegistrationOtpChallenge" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "email" character varying(254) NOT NULL,
        "display_name" character varying(100) NOT NULL,
        "password_hash" text NOT NULL,
        "code_hash" character varying(64) NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'SENDING',
        "attempts" integer NOT NULL DEFAULT 0,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "resend_available_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_RegistrationOtpChallenge_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_RegistrationOtpChallenge_email" ON "RegistrationOtpChallenge" ("email")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_RegistrationOtpChallenge_email"`);
    await queryRunner.query(`DROP TABLE "RegistrationOtpChallenge"`);
  }
}
