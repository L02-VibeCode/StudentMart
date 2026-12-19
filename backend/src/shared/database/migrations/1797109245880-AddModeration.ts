import { MigrationInterface, QueryRunner } from "typeorm";

export class AddModeration1797109245880 implements MigrationInterface {
    name = 'AddModeration1797109245880'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "AccountBlock" ("blockerId" uuid NOT NULL, "blockedId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_AccountBlock_distinct" CHECK ("blockerId" <> "blockedId"), CONSTRAINT "PK_d497c4b989cf5a9299a68114954" PRIMARY KEY ("blockerId", "blockedId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_AccountBlock_page" ON "AccountBlock" ("blockerId", "createdAt" DESC, "blockedId" DESC)`);
        await queryRunner.query(`CREATE INDEX "IDX_AccountBlock_blocked" ON "AccountBlock" ("blockedId") `);
        await queryRunner.query(`CREATE TABLE "Report" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "reporterId" uuid NOT NULL, "targetType" character varying(16) NOT NULL, "targetListingId" uuid, "targetAccountId" uuid, "reason" character varying(32) NOT NULL, "description" character varying(1000), "status" character varying(16) NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_Report_reason" CHECK ("reason" IN ('SCAM', 'PROHIBITED_ITEM', 'MISLEADING', 'INAPPROPRIATE', 'HARASSMENT', 'SPAM', 'OTHER')), CONSTRAINT "CHK_Report_target" CHECK (("targetType" = 'LISTING' AND "targetListingId" IS NOT NULL AND "targetAccountId" IS NULL)
  OR ("targetType" = 'ACCOUNT' AND "targetAccountId" IS NOT NULL AND "targetListingId" IS NULL)), CONSTRAINT "CHK_Report_type" CHECK ("targetType" IN ('LISTING', 'ACCOUNT')), CONSTRAINT "PK_9dbb4c593be9832c28a5793e258" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_Report_pending_account" ON "Report" ("reporterId", "targetAccountId") WHERE "status" = 'PENDING' AND "targetAccountId" IS NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_Report_pending_listing" ON "Report" ("reporterId", "targetListingId") WHERE "status" = 'PENDING' AND "targetListingId" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "AccountBlock" ADD CONSTRAINT "FK_4ce6077c563420db10b43f78ade" FOREIGN KEY ("blockerId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "AccountBlock" ADD CONSTRAINT "FK_2e8012abcc054e0a807f2adfbc5" FOREIGN KEY ("blockedId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Report" ADD CONSTRAINT "FK_02e831262356b438babd68bf5c2" FOREIGN KEY ("reporterId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Report" ADD CONSTRAINT "FK_ca2760bdd4fc561d74dea37b85b" FOREIGN KEY ("targetListingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Report" ADD CONSTRAINT "FK_156b6f9e4cd8c5ac52476b145cb" FOREIGN KEY ("targetAccountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Report" DROP CONSTRAINT "FK_156b6f9e4cd8c5ac52476b145cb"`);
        await queryRunner.query(`ALTER TABLE "Report" DROP CONSTRAINT "FK_ca2760bdd4fc561d74dea37b85b"`);
        await queryRunner.query(`ALTER TABLE "Report" DROP CONSTRAINT "FK_02e831262356b438babd68bf5c2"`);
        await queryRunner.query(`ALTER TABLE "AccountBlock" DROP CONSTRAINT "FK_2e8012abcc054e0a807f2adfbc5"`);
        await queryRunner.query(`ALTER TABLE "AccountBlock" DROP CONSTRAINT "FK_4ce6077c563420db10b43f78ade"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_Report_pending_listing"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_Report_pending_account"`);
        await queryRunner.query(`DROP TABLE "Report"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_AccountBlock_blocked"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_AccountBlock_page"`);
        await queryRunner.query(`DROP TABLE "AccountBlock"`);
    }

}
