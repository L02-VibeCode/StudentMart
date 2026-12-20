import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccountPhoneAndAddress1797770000000 implements MigrationInterface {
  name = "AddAccountPhoneAndAddress1797770000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Account" ADD "phone_number" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "Account" ADD "address" character varying(300)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "Account" DROP COLUMN "address"`);
    await queryRunner.query(`ALTER TABLE "Account" DROP COLUMN "phone_number"`);
  }
}
