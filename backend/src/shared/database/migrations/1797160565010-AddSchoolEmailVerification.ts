import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSchoolEmailVerification1797160565010 implements MigrationInterface {
    name = 'AddSchoolEmailVerification1797160565010'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "SchoolEmailDomain" ("domain" character varying(253) NOT NULL, "schoolId" uuid NOT NULL, "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_SchoolEmailDomain_domain" CHECK (domain = lower(domain) AND domain <> '' AND domain !~ '[[:space:]]'), CONSTRAINT "PK_5da2de5e7ef52676c79cce1435c" PRIMARY KEY ("domain"))`);
        await queryRunner.query(`CREATE TABLE "SchoolEmailVerification" ("accountId" uuid NOT NULL, "email" character varying(254), "emailVersion" integer NOT NULL DEFAULT '0', "schoolId" uuid, "verifiedAt" TIMESTAMP WITH TIME ZONE, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_SchoolEmailVerification_status" CHECK (("verifiedAt" IS NULL AND "schoolId" IS NULL) OR
  ("verifiedAt" IS NOT NULL AND "schoolId" IS NOT NULL AND email IS NOT NULL)), CONSTRAINT "CHK_SchoolEmailVerification_version" CHECK ("emailVersion" >= 0), CONSTRAINT "PK_0841940c9f20af4fd7977b5a99b" PRIMARY KEY ("accountId"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_SchoolEmailVerification_verified_email" ON "SchoolEmailVerification" ("email") WHERE "verifiedAt" IS NOT NULL`);
        await queryRunner.query(`CREATE TABLE "SchoolEmailOtp" ("id" uuid NOT NULL, "accountId" uuid NOT NULL, "email" character varying(254) NOT NULL, "emailVersion" integer NOT NULL, "codeHash" character(64) NOT NULL, "status" character varying(16) NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "sentAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_SchoolEmailOtp_expiry" CHECK ("expiresAt" > "createdAt"), CONSTRAINT "CHK_SchoolEmailOtp_attempts" CHECK (attempts >= 0), CONSTRAINT "CHK_SchoolEmailOtp_status" CHECK (status IN ('SENDING','PENDING','CONSUMED','SUPERSEDED','LOCKED','FAILED')), CONSTRAINT "PK_0db107e46d261d6ab5ce777128c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_SchoolEmailOtp_email_created" ON "SchoolEmailOtp" ("email", "createdAt" DESC)`);
        await queryRunner.query(`CREATE INDEX "IDX_SchoolEmailOtp_account_created" ON "SchoolEmailOtp" ("accountId", "createdAt" DESC)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_SchoolEmailOtp_active" ON "SchoolEmailOtp" ("accountId") WHERE status IN ('SENDING','PENDING')`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailDomain" ADD CONSTRAINT "FK_e0ac9d386a00831ea0a320e6743" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailVerification" ADD CONSTRAINT "FK_0841940c9f20af4fd7977b5a99b" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailVerification" ADD CONSTRAINT "FK_77ecb2987b32ae17b1ce6b51cf7" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailOtp" ADD CONSTRAINT "FK_f5378d400d39f9b1464db0a9c34" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "SchoolEmailOtp" DROP CONSTRAINT "FK_f5378d400d39f9b1464db0a9c34"`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailVerification" DROP CONSTRAINT "FK_77ecb2987b32ae17b1ce6b51cf7"`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailVerification" DROP CONSTRAINT "FK_0841940c9f20af4fd7977b5a99b"`);
        await queryRunner.query(`ALTER TABLE "SchoolEmailDomain" DROP CONSTRAINT "FK_e0ac9d386a00831ea0a320e6743"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_SchoolEmailOtp_active"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_SchoolEmailOtp_account_created"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_SchoolEmailOtp_email_created"`);
        await queryRunner.query(`DROP TABLE "SchoolEmailOtp"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_SchoolEmailVerification_verified_email"`);
        await queryRunner.query(`DROP TABLE "SchoolEmailVerification"`);
        await queryRunner.query(`DROP TABLE "SchoolEmailDomain"`);
    }

}
