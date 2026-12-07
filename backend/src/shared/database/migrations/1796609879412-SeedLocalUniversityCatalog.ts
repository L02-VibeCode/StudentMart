import type { MigrationInterface, QueryRunner } from "typeorm";

// Curated from official university listings and campus addresses:
// https://vnuhcm.edu.vn/ve-dhqg-hcm?t=gioi-thieu
// https://vnuhcm.edu.vn/khu-do-thi
// https://tuyensinh.vnuhcm.edu.vn/index.php?route=catalog/gioithieu&tid=9
// https://ts.hcmuaf.edu.vn/vn/tin-tuc/gioi-thieu-ve-truong-dai-hoc-nong-lam-tp-ho-chi-minh-60056
export const localUniversityCatalog = [
  ["HCMUT", "Trường Đại học Bách khoa, ĐHQG-HCM"],
  ["HCMUS", "Trường Đại học Khoa học tự nhiên, ĐHQG-HCM"],
  ["HCMUSSH", "Trường Đại học Khoa học Xã hội và Nhân văn, ĐHQG-HCM"],
  ["IU", "Trường Đại học Quốc tế, ĐHQG-HCM"],
  ["UIT", "Trường Đại học Công nghệ Thông tin, ĐHQG-HCM"],
  ["UEL", "Trường Đại học Kinh tế - Luật, ĐHQG-HCM"],
  ["UHS", "Trường Đại học Khoa học Sức khỏe, ĐHQG-HCM"],
  ["HCMUAF", "Trường Đại học Nông Lâm TP.HCM"],
] as const;

export class SeedLocalUniversityCatalog1796609879412 implements MigrationInterface {
  name = "SeedLocalUniversityCatalog1796609879412";

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const [index, [code, name]] of localUniversityCatalog.entries()) {
      await queryRunner.query(
        'INSERT INTO "School" ("id", "code", "name") VALUES ($1, $2, $3) ON CONFLICT ("code") DO NOTHING',
        [`b37a0000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, code, name],
      );
    }
  }

  async down(): Promise<void> {
    throw new Error("School catalog data is forward-only; use a reviewed forward migration to preserve profile references.");
  }
}
