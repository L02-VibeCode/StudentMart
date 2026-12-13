import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSchoolEmailVerification1796697813811 implements MigrationInterface {
    name = 'AddSchoolEmailVerification1796697813811'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "SchoolEmailChallenge" ("accountId" uuid NOT NULL, "schoolId" uuid NOT NULL, "email" character varying(254) NOT NULL, "codeHash" character varying(64) NOT NULL, "attempts" integer NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lastSentAt" TIMESTAMP WITH TIME ZONE NOT NULL, "windowStartedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "sendCount" integer NOT NULL, "consumedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_6afbe498775d671da56c3669656" PRIMARY KEY ("accountId"))`);
        await queryRunner.query(`ALTER TABLE "Account" ADD "verified_school_id" uuid`);
        await queryRunner.query(`ALTER TABLE "Account" ADD "verified_school_email" character varying(254)`);
        await queryRunner.query(`ALTER TABLE "Account" ADD "school_verified_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_Account_verified_school_email" ON "Account" ("verified_school_email") WHERE "verified_school_email" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "Account" ADD CONSTRAINT "CHK_Account_school_verification" CHECK (("verified_school_id" IS NULL AND "verified_school_email" IS NULL AND "school_verified_at" IS NULL) OR ("verified_school_id" IS NOT NULL AND "verified_school_email" IS NOT NULL AND "school_verified_at" IS NOT NULL))`);
        await queryRunner.query(`ALTER TABLE "Account" ADD CONSTRAINT "FK_db0ee2d2ecffd37dd5fdb7f3c14" FOREIGN KEY ("verified_school_id") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailChallenge" ADD CONSTRAINT "FK_6afbe498775d671da56c3669656" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailChallenge" ADD CONSTRAINT "FK_ffb25ba72bf2beedfec7404cf0c" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "SchoolEmailChallenge" DROP CONSTRAINT "FK_ffb25ba72bf2beedfec7404cf0c"`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailChallenge" DROP CONSTRAINT "FK_6afbe498775d671da56c3669656"`);
        await queryRunner.query(`ALTER TABLE "Account" DROP CONSTRAINT "FK_db0ee2d2ecffd37dd5fdb7f3c14"`);
        await queryRunner.query(`ALTER TABLE "Account" DROP CONSTRAINT "CHK_Account_school_verification"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_Account_verified_school_email"`);
        await queryRunner.query(`ALTER TABLE "Account" DROP COLUMN "school_verified_at"`);
        await queryRunner.query(`ALTER TABLE "Account" DROP COLUMN "verified_school_email"`);
        await queryRunner.query(`ALTER TABLE "Account" DROP COLUMN "verified_school_id"`);
        await queryRunner.query(`DROP TABLE "SchoolEmailChallenge"`);
    }

}
