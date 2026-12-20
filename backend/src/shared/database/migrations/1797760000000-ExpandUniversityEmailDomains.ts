import type { MigrationInterface, QueryRunner } from "typeorm";

const additionalSchools = [
  ["b37a0000-0000-4000-8000-000000000011", "UEH", "Đại học Kinh tế TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000012", "HCMUTE", "Trường Đại học Sư phạm Kỹ thuật TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000013", "TDTU", "Trường Đại học Tôn Đức Thắng"],
  ["b37a0000-0000-4000-8000-000000000014", "FPTU", "Trường Đại học FPT"],
  ["b37a0000-0000-4000-8000-000000000015", "PTIT", "Học viện Công nghệ Bưu chính Viễn thông"],
  ["b37a0000-0000-4000-8000-000000000016", "IUH", "Trường Đại học Công nghiệp TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000017", "HCMUE", "Trường Đại học Sư phạm TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000018", "SGU", "Trường Đại học Sài Gòn"],
  ["b37a0000-0000-4000-8000-000000000019", "OU", "Trường Đại học Mở TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000020", "FTU", "Trường Đại học Ngoại thương"],
  ["b37a0000-0000-4000-8000-000000000021", "NEU", "Đại học Kinh tế Quốc dân"],
  ["b37a0000-0000-4000-8000-000000000022", "HUST", "Đại học Bách khoa Hà Nội"],
  ["b37a0000-0000-4000-8000-000000000023", "VLU", "Trường Đại học Văn Lang"],
  ["b37a0000-0000-4000-8000-000000000024", "HUTECH", "Trường Đại học Công nghệ TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000025", "HUFLIT", "Trường Đại học Ngoại ngữ - Tin học TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000026", "UMP", "Đại học Y Dược TP.HCM"],
  ["b37a0000-0000-4000-8000-000000000027", "ULAW", "Trường Đại học Luật TP.HCM"],
] as const;

const additionalDomains = [
  ["HCMUAF", "hcmuaf.edu.vn"],
  ["HCMUAF", "st.hcmuaf.edu.vn"],
  ["HCMUSSH", "student.hcmussh.edu.vn"],
  ["UHS", "student.uhsvnu.edu.vn"],
  ["UEH", "ueh.edu.vn"],
  ["UEH", "st.ueh.edu.vn"],
  ["HCMUTE", "hcmute.edu.vn"],
  ["HCMUTE", "student.hcmute.edu.vn"],
  ["TDTU", "tdtu.edu.vn"],
  ["TDTU", "student.tdtu.edu.vn"],
  ["FPTU", "fpt.edu.vn"],
  ["PTIT", "ptit.edu.vn"],
  ["PTIT", "student.ptit.edu.vn"],
  ["IUH", "iuh.edu.vn"],
  ["IUH", "student.iuh.edu.vn"],
  ["HCMUE", "hcmue.edu.vn"],
  ["HCMUE", "student.hcmue.edu.vn"],
  ["SGU", "sgu.edu.vn"],
  ["SGU", "sv.sgu.edu.vn"],
  ["OU", "ou.edu.vn"],
  ["FTU", "ftu.edu.vn"],
  ["NEU", "neu.edu.vn"],
  ["NEU", "st.neu.edu.vn"],
  ["HUST", "hust.edu.vn"],
  ["HUST", "sis.hust.edu.vn"],
  ["VLU", "vlu.edu.vn"],
  ["VLU", "vanlanguni.vn"],
  ["HUTECH", "hutech.edu.vn"],
  ["HUTECH", "sv.hutech.edu.vn"],
  ["HUFLIT", "huflit.edu.vn"],
  ["HUFLIT", "st.huflit.edu.vn"],
  ["UMP", "ump.edu.vn"],
  ["ULAW", "hcmulaw.edu.vn"],
  ["ULAW", "email.hcmulaw.edu.vn"],
] as const;

export class ExpandUniversityEmailDomains1797760000000 implements MigrationInterface {
  name = "ExpandUniversityEmailDomains1797760000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const school of additionalSchools) {
      await queryRunner.query(
        'INSERT INTO "School" ("id", "code", "name") VALUES ($1, $2, $3) ON CONFLICT ("code") DO NOTHING',
        [...school],
      );
    }
    for (const [code, domain] of additionalDomains) {
      const [school] = await queryRunner.query('SELECT id FROM "School" WHERE code = $1', [code]);
      if (!school) throw new Error(`Missing school code: ${code}`);
      await queryRunner.query(
        'INSERT INTO "SchoolEmailDomain" (domain, "schoolId", active) VALUES ($1, $2, true) ON CONFLICT (domain) DO NOTHING',
        [domain, school.id],
      );
    }
  }

  async down(): Promise<void> {
    throw new Error("University email domain catalog is forward-only.");
  }
}
