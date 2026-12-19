import type { MigrationInterface, QueryRunner } from "typeorm";

const domains = [
  ["HCMUT", "hcmut.edu.vn"],
  ["HCMUS", "hcmus.edu.vn"],
  ["HCMUS", "student.hcmus.edu.vn"],
  ["HCMUSSH", "hcmussh.edu.vn"],
  ["IU", "hcmiu.edu.vn"],
  ["IU", "student.hcmiu.edu.vn"],
  ["UIT", "uit.edu.vn"],
  ["UIT", "gm.uit.edu.vn"],
  ["UEL", "uel.edu.vn"],
  ["UEL", "st.uel.edu.vn"],
  ["AGU", "agu.edu.vn"],
  ["AGU", "student.agu.edu.vn"],
  ["UHS", "uhsvnu.edu.vn"],
  ["UHS", "medvnu.edu.vn", false],
  ["UHS", "student.medvnu.edu.vn", false],
  ["IER", "hcmier.edu.vn"],
] as const;

export class SeedSchoolEmailDomains1797160565011 implements MigrationInterface {
  name = "SeedSchoolEmailDomains1797160565011";

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const school of [
      ["b37a0000-0000-4000-8000-000000000009", "AGU", "Trường Đại học An Giang, ĐHQG-HCM"],
      ["b37a0000-0000-4000-8000-000000000010", "IER", "Viện Môi trường và Tài nguyên, ĐHQG-HCM"],
    ]) {
      await queryRunner.query(
        'INSERT INTO "School" ("id", "code", "name") VALUES ($1, $2, $3) ON CONFLICT ("code") DO NOTHING',
        school,
      );
    }
    for (const [code, domain, active = true] of domains) {
      const [school] = await queryRunner.query('SELECT id FROM "School" WHERE code = $1', [code]);
      if (!school) throw new Error(`Missing school code: ${code}`);
      await queryRunner.query(
        'INSERT INTO "SchoolEmailDomain" (domain, "schoolId", active) VALUES ($1, $2, $3) ON CONFLICT (domain) DO NOTHING',
        [domain, school.id, active],
      );
      const [stored] = await queryRunner.query('SELECT "schoolId" FROM "SchoolEmailDomain" WHERE domain = $1', [domain]);
      if (stored?.schoolId !== school.id) throw new Error(`Domain ${domain} does not belong to ${code}`);
    }
  }

  async down(): Promise<void> {
    throw new Error("School email domains are forward-only. Use a reviewed forward migration.");
  }
}
