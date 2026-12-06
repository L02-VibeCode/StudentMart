import { MigrationInterface, QueryRunner } from "typeorm";

export class AddListingLifecycle1794796181266 implements MigrationInterface {
    name = 'AddListingLifecycle1794796181266'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Listing" ADD "completion" character varying(16)`);
        await queryRunner.query(`ALTER TABLE "Listing" ADD "removalActor" character varying(16)`);
        await queryRunner.query(`ALTER TABLE "Listing" ADD "priorStatus" character varying(16)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Listing" DROP COLUMN "priorStatus"`);
        await queryRunner.query(`ALTER TABLE "Listing" DROP COLUMN "removalActor"`);
        await queryRunner.query(`ALTER TABLE "Listing" DROP COLUMN "completion"`);
    }

}
