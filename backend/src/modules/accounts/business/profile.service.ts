import { DataSource, QueryFailedError } from "typeorm";
import { ZodError } from "zod";
import { Account } from "./account.entity";
import { School, Area } from "./catalog.entity";
import { SchoolEmailDomain, SchoolEmailVerification } from "../../verification/business/school-email.entity";
import { privateAccountDto, withPrivateProfile } from "./account-projection";
export type UpdateProfileInput = { displayName?: string; bio?: string | null; phoneNumber?: string | null; address?: string | null; declaredSchoolId?: string | null; areaId?: string | null };
export type SchoolCatalogInput = Pick<School, "code" | "name">;
export type SchoolCatalogUpdate = Partial<SchoolCatalogInput>;
import { AuthError } from "../../auth/business/auth-errors";
import { recordNotification, sendExpoPush } from "../../notifications/business/notification-publisher";

function isSchoolCodeConflict(error: unknown): boolean {
  return error instanceof QueryFailedError
    && error.driverError.code === "23505"
    && error.driverError.constraint === "UQ_6cf8f22b5638a54a216e1c6ab5f";
}

export class ProfileService {
  constructor(private readonly source: DataSource) {}
  catalog(kind: "schools" | "areas") {
    return this.source.getRepository(kind === "schools" ? School : Area).find({ order: { name: "ASC", id: "ASC" } });
  }
  async createSchool(input: SchoolCatalogInput) {
    try {
      const schools = this.source.getRepository(School);
      return await schools.save(schools.create(input));
    } catch (error) {
      if (isSchoolCodeConflict(error)) throw new AuthError(409, "CATALOG_CODE_TAKEN");
      throw error;
    }
  }
  async updateSchool(id: string, input: SchoolCatalogUpdate) {
    try {
      return await this.source.transaction(async manager => {
        const schools = manager.getRepository(School);
        const school = await schools.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
        if (!school) throw new AuthError(404, "NOT_FOUND");
        schools.merge(school, input);
        return schools.save(school);
      });
    } catch (error) {
      if (isSchoolCodeConflict(error)) throw new AuthError(409, "CATALOG_CODE_TAKEN");
      throw error;
    }
  }
  async deleteSchool(id: string): Promise<void> {
    await this.source.transaction(async manager => {
      const schools = manager.getRepository(School);
      const school = await schools.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
      if (!school) throw new AuthError(404, "NOT_FOUND");
      if (await manager.existsBy(Account, { declaredSchoolId: id })
        || await manager.existsBy(SchoolEmailDomain, { schoolId: id })
        || await manager.existsBy(SchoolEmailVerification, { schoolId: id })) {
        throw new AuthError(409, "CATALOG_IN_USE");
      }
      await schools.remove(school);
    });
  }
  async update(accountId: string, input: UpdateProfileInput) {
    return this.source.transaction(async manager => {
      const accounts = manager.getRepository(Account);
      const account = await accounts.createQueryBuilder("account").addSelect("account.loginDisabledAt")
        .where("account.id = :accountId", { accountId }).setLock("pessimistic_write").getOne();
      if (!account) throw new AuthError(401, "UNAUTHENTICATED");
      if (account.loginDisabledAt) throw new AuthError(403, "FORBIDDEN");
      for (const [field, entity] of [["declaredSchoolId", School], ["areaId", Area]] as const) {
        const id = input[field];
        if (id) {
          const found = await manager.getRepository(entity).createQueryBuilder("lookup").where("lookup.id = :id", { id })
            .setLock("pessimistic_read").getOne();
          if (!found) throw new ZodError([{ code: "custom", path: [field], message: "Invalid lookup" }]);
        }
      }
      await accounts.update({ id: accountId }, input);
      await recordNotification(manager, {
        recipientId: accountId,
        type: "PROFILE_UPDATED",
        category: "ACCOUNT",
        title: "Hồ sơ đã được cập nhật",
        body: "Thông tin cá nhân của bạn đã được lưu thành công.",
      });
      const saved = await withPrivateProfile(accounts.createQueryBuilder("account"))
        .where("account.id = :accountId", { accountId }).getOneOrFail();
      return privateAccountDto(saved);
    }).then(dto => {
      void sendExpoPush(this.source, accountId, {
        title: "Hồ sơ đã được cập nhật",
        body: "Thông tin cá nhân của bạn đã được lưu thành công.",
        data: { category: "ACCOUNT", type: "PROFILE_UPDATED" },
      });
      return dto;
    });
  }
}
