import "reflect-metadata";
import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { In } from "typeorm";
import source from "../shared/database/data-source";
import { loadConfig } from "../shared/config/env";
import { Account, AccountRole } from "../modules/accounts/business/account.entity";
import { Area, School } from "../modules/accounts/business/catalog.entity";
import { Listing, ListingCategory, ListingImage } from "../modules/listings/business/listing.entity";
import { ListingMedia } from "../modules/listings/business/listing-media.entity";
import { ChatMessage, Conversation, ConversationParticipant } from "../modules/chat/business/conversation.entity";
import { verifyPassword } from "../modules/auth/business/password";

export const seedId = (kind: number, n: number) => `5eed${String(kind).padStart(4, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const seedSchools = [
  ["HCMUT", "Trường Đại học Bách khoa – ĐHQG-HCM"],
  ["HCMUS", "Trường Đại học Khoa học Tự nhiên – ĐHQG-HCM"],
  ["UIT", "Trường Đại học Công nghệ Thông tin – ĐHQG-HCM"],
  ["IU", "Trường Đại học Quốc tế – ĐHQG-HCM"],
  ["USSH", "Trường Đại học Khoa học Xã hội và Nhân văn – ĐHQG-HCM"],
  ["UEL", "Trường Đại học Kinh tế – Luật – ĐHQG-HCM"],
] as const;
const products: Record<string, string[]> = {
  HOME_APPLIANCES: ["Quạt bàn", "Ấm siêu tốc", "Máy sấy tóc", "Đèn ngủ"],
  KITCHENWARE: ["Nồi cơm điện mini", "Bộ hộp đựng thức ăn", "Chảo chống dính", "Bình giữ nhiệt"],
  ROOM_FURNITURE: ["Bàn học gấp", "Ghế tựa", "Kệ sách nhỏ", "Tủ vải phòng trọ"],
  PHONES_TABLETS: ["Điện thoại Android", "Máy tính bảng học online", "iPhone cũ", "Máy đọc sách"],
  LAPTOPS_COMPUTERS: ["Laptop học lập trình", "Màn hình 24 inch", "Laptop văn phòng", "Máy tính để bàn"],
  ELECTRONIC_COMPONENTS: ["RAM laptop 8GB", "SSD 256GB", "Bộ kit Arduino", "Bộ linh kiện thực hành"],
  TECH_ACCESSORIES: ["Chuột không dây", "Bàn phím cơ", "Tai nghe", "Hub USB-C"],
  BOOKS: ["Sách kỹ năng học tập", "Tiểu thuyết tiếng Việt", "Sách tiếng Anh", "Sách quản lý tài chính"],
  TEXTBOOKS_MATERIALS: ["Giáo trình Giải tích", "Giáo trình Vật lý", "Tài liệu TOEIC", "Giáo trình Kinh tế vi mô"],
  STATIONERY_STUDY_TOOLS: ["Máy tính Casio", "Bộ dụng cụ vẽ", "Bảng viết mini", "Bộ bút và sổ tay"],
  CLOTHING_ACCESSORIES: ["Áo khoác sinh viên", "Áo sơ mi", "Giày thể thao", "Đồng hồ"],
  BAGS_BACKPACKS: ["Ba lô laptop", "Túi tote", "Túi đeo chéo", "Va li nhỏ"],
  SPORTS_EQUIPMENT: ["Vợt cầu lông", "Bóng rổ", "Thảm yoga", "Bộ tạ tay"],
  MUSICAL_INSTRUMENTS: ["Đàn guitar", "Đàn ukulele", "Keyboard mini", "Kalimba"],
  BICYCLES_ACCESSORIES: ["Xe đạp đi học", "Mũ bảo hiểm xe đạp", "Khóa xe đạp", "Bơm xe mini"],
  OTHER_STUDENT_GOODS: ["Ô gấp", "Áo mưa", "Hộp dụng cụ", "Chậu cây để bàn"],
};
const surnames = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Đặng", "Bùi", "Đỗ", "Hồ"];
const names = ["Minh Anh", "Gia Huy", "Ngọc Linh", "Tuấn Kiệt", "Phương Thảo", "Đức Minh", "Thanh Hà", "Quốc Bảo", "Khánh Vy", "Nhật Nam"];

export async function seedData() {
  const config = loadConfig();
  const host = new URL(config.DATABASE_URL!).hostname;
  if (config.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error("Seed only supports a local development/test database.");
  }
  const credentialPath = resolve(__dirname, "../../..", ".seed-data/credentials.json");
  mkdirSync(resolve(credentialPath, ".."), { recursive: true });
  let password: string;
  if (existsSync(credentialPath)) {
    const saved = JSON.parse(readFileSync(credentialPath, "utf8"));
    if (saved.dataset !== "studentmart-demo-v1" || typeof saved.password !== "string" || saved.password.length < 8) throw new Error("Invalid seed credential file.");
    password = saved.password;
  } else {
    password = randomBytes(18).toString("base64url");
    writeFileSync(credentialPath, JSON.stringify({ dataset: "studentmart-demo-v1", password,
      emails: Array.from({ length: 100 }, (_, i) => `student${String(i + 1).padStart(3, "0")}@seed.studentmart.test`),
      note: "Local demo accounts only. 001–050 have synthetic school verification; 051–100 are unverified.",
    }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  }
  await source.initialize();
  try {
    await source.runMigrations({ transaction: "all" });
    const report = await source.transaction(async m => {
      await m.query("SELECT pg_advisory_xact_lock(hashtext('studentmart-demo-v1'))");
      const accounts = m.getRepository(Account);
      const existing = await accounts.createQueryBuilder("a").addSelect("a.passwordHash")
        .where("a.id IN (:...ids)", { ids: Array.from({ length: 100 }, (_, i) => seedId(1, i + 1)) }).getMany();
      for (const row of existing) {
        const index = Number(row.id.slice(-12));
        if (row.email !== `student${String(index).padStart(3, "0")}@seed.studentmart.test` || !await verifyPassword(password, row.passwordHash)) {
          throw new Error("Seed identity/credential collision. Existing accounts were preserved.");
        }
      }
      for (const [i, [code, name]] of seedSchools.entries()) {
        await m.getRepository(School).createQueryBuilder().insert().values({ id: seedId(2, i + 1), code, name }).orIgnore().execute();
      }
      const schools = await m.getRepository(School).find({ where: { code: In(seedSchools.map(s => s[0])) }, order: { code: "ASC" } });
      const categories = await m.getRepository(ListingCategory).find({ order: { code: "ASC" } });
      const areas = await m.getRepository(Area).find({ order: { code: "ASC" } });
      if (!schools.length || !areas.length || !categories.length) throw new Error("Run catalog migrations before seeding.");
      const now = Date.now();
      const existingIds = new Set(existing.map(a => a.id));
      for (let i = 0; i < 100; i++) {
        if (existingIds.has(seedId(1, i + 1))) continue;
        const salt = randomBytes(16).toString("hex");
        const school = schools[i % schools.length];
        const verified = i < 50;
        const createdAt = new Date(now - (90 - i % 60) * 86400000);
        await accounts.insert({ id: seedId(1, i + 1), email: `student${String(i + 1).padStart(3, "0")}@seed.studentmart.test`,
          passwordHash: `scrypt$16384$8$1$${salt}$${scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex")}`,
          displayName: `${surnames[Math.floor(i / 10)]} ${names[i % 10]}`, role: AccountRole.MEMBER,
          declaredSchoolId: school.id, areaId: areas[i % areas.length].id,
          bio: `[Dữ liệu mẫu] Sinh viên năm ${i % 4 + 1}, ưu tiên giao dịch trực tiếp tại Làng Đại học.`,
          avatarUrl: null, avatarPublicId: null, loginDisabledAt: null,
          verifiedSchoolId: verified ? school.id : null,
          verifiedSchoolEmail: verified ? `sv${String(i + 1).padStart(3, "0")}@${school.code.toLowerCase()}.example.test` : null,
          schoolVerifiedAt: verified ? new Date(createdAt.getTime() + 86400000) : null, createdAt, updatedAt: createdAt });
      }
      for (let i = 0; i < 500; i++) {
        const id = seedId(3, i + 1);
        const ownerId = seedId(1, i % 100 + 1);
        const prior = await m.getRepository(Listing).findOneBy({ id });
        if (prior) {
          if (prior.ownerId !== ownerId) throw new Error("Seed listing identity collision.");
          continue;
        }
        const category = categories[i % categories.length];
        const variants = products[category.code] ?? [category.name];
        const product = variants[Math.floor(i / categories.length) % variants.length];
        const type = i % 10 < 7 ? "SELL" : i % 10 < 9 ? "BUY" : "EXCHANGE";
        const price = (i % 40 + 1) * 25000;
        const createdAt = new Date(now - (500 - i) * 3600000);
        await m.getRepository(Listing).insert({ id, ownerId, categoryId: category.id, areaId: areas[i % areas.length].id,
          type, title: `${type === "BUY" ? "Cần mua" : type === "EXCHANGE" ? "Trao đổi" : "Thanh lý"} ${product.toLowerCase()} #${String(i + 1).padStart(3, "0")}`,
          description: `[Dữ liệu mẫu] ${product} dành cho sinh viên. ${type === "BUY" ? "Cần mua để phục vụ học tập và sinh hoạt." : "Dùng cẩn thận, có thể kiểm tra trực tiếp trước khi nhận."} Hẹn giao tại ${areas[i % areas.length].name}. Giá có thể thương lượng; không yêu cầu đặt cọc.`,
          price: type === "SELL" ? price : null, budget: type === "BUY" ? price : null,
          condition: type === "BUY" ? null : i % 4 === 0 ? "USED_FAIR" : "USED_GOOD",
          exchangeWanted: type === "EXCHANGE" ? "Đổi sách, đồ học tập hoặc đồ dùng có giá trị tương đương." : null,
          status: "OPEN", version: 1, createdAt, updatedAt: createdAt });
        if (type !== "BUY") {
          const mediaId = seedId(4, i + 1);
          // Explicit placeholder, not an upload or a claimed Cloudinary asset.
          await m.getRepository(ListingMedia).insert({ id: mediaId, ownerId, listingId: id, state: "ATTACHED",
            publicId: `seed-demo/${mediaId}`, url: `https://placehold.co/800x600/png?text=StudentMart+DEMO+${i + 1}`,
            width: 800, height: 600, createdAt, expiresAt: new Date(now + 365 * 86400000) });
          await m.getRepository(ListingImage).insert({ id: seedId(5, i + 1), listingId: id, mediaId, position: 0 });
        }
      }
      for (let i = 0; i < 200; i++) {
        const id = seedId(6, i + 1);
        const listing = await m.getRepository(Listing).findOneByOrFail({ id: seedId(3, i + 1) });
        const buyerId = seedId(1, (i + 17) % 100 + 1);
        const createdAt = new Date(now - (200 - i) * 1800000);
        await m.getRepository(Conversation).createQueryBuilder().insert().values({ id, listingId: listing.id,
          ownerId: listing.ownerId, initiatorId: buyerId, lastSeq: 6,
          lastMessageAt: new Date(createdAt.getTime() + 360000), createdAt,
          updatedAt: new Date(createdAt.getTime() + 360000),
        }).orIgnore().execute();
        await m.getRepository(ConversationParticipant).createQueryBuilder().insert().values([
          { conversationId: id, accountId: listing.ownerId, role: "OWNER", lastReadSeq: i % 3 === 0 ? 0 : 6 },
          { conversationId: id, accountId: buyerId, role: "INITIATOR", lastReadSeq: 4 },
        ]).orIgnore().execute();
        const texts = [
          `Chào bạn, tin “${listing.title}” còn không?`, "Chào bạn, mình vẫn còn nhé.",
          "Mình có thể xem trực tiếp vào chiều nay không?", "Được nhé, mình hẹn ở Nhà Văn hóa Sinh viên lúc 17 giờ.",
          "Cho mình kiểm tra trước khi nhận nhé, mình không đặt cọc trước.", "Được bạn, kiểm tra thoải mái. Hẹn gặp bạn!",
        ];
        for (let j = 0; j < texts.length; j++) {
          await m.getRepository(ChatMessage).createQueryBuilder().insert().values({ id: seedId(7, i * 6 + j + 1), conversationId: id,
            seq: j + 1, senderId: j % 2 === 0 ? buyerId : listing.ownerId, clientMessageId: seedId(8, i * 6 + j + 1), text: texts[j],
            createdAt: new Date(createdAt.getTime() + (j + 1) * 60000),
          }).orIgnore().execute();
        }
      }
      const accountIds = Array.from({ length: 100 }, (_, i) => seedId(1, i + 1));
      const listingIds = Array.from({ length: 500 }, (_, i) => seedId(3, i + 1));
      const conversationIds = Array.from({ length: 200 }, (_, i) => seedId(6, i + 1));
      return {
        accounts: await accounts.countBy({ id: In(accountIds) }),
        verifiedAccounts: await accounts.createQueryBuilder("a").where("a.id IN (:...ids)", { ids: accountIds }).andWhere('a."school_verified_at" IS NOT NULL').getCount(),
        listings: await m.getRepository(Listing).countBy({ id: In(listingIds) }),
        conversations: await m.getRepository(Conversation).countBy({ id: In(conversationIds) }),
        messages: await m.getRepository(ChatMessage).countBy({ conversationId: In(conversationIds) }),
        categories: await m.getRepository(Listing).createQueryBuilder("l").select('l."categoryId"', "id").addSelect("COUNT(*)", "count")
          .where("l.id IN (:...ids)", { ids: listingIds }).groupBy('l."categoryId"').getRawMany(),
      };
    });
    console.log(JSON.stringify(report, null, 2));
    console.log("Seed complete. Local login credentials: .seed-data/credentials.json (gitignored; password is never printed).");
  } finally { if (source.isInitialized) await source.destroy(); }
}

if (require.main === module) void seedData().catch((error: unknown) => {
  // Database errors can contain row values/password hashes. Never print the raw error.
  const code = (error as { driverError?: { code?: string }; code?: string })?.driverError?.code ?? (error as { code?: string })?.code ?? "SEED_FAILED";
  console.error(`Seed failed (${code}). Verify local DATABASE_URL, migrations, and the seed credential file. Existing data is not reset.`);
  process.exitCode = 1;
});
