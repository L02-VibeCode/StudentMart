import type { ObjectLiteral, SelectQueryBuilder } from "typeorm";
import type { Account } from "./account.entity";
import type { SchoolEmailVerification } from "../../verification/business/school-email.entity";

export function withPrivateProfile<T extends ObjectLiteral>(query: SelectQueryBuilder<T>) {
  return query.leftJoinAndSelect("account.declaredSchool", "declaredSchool")
    .leftJoinAndSelect("account.area", "area")
    .leftJoinAndSelect("account.verification", "verification")
    .leftJoinAndSelect("verification.school", "verifiedSchool");
}

export function verificationDto(record: Pick<SchoolEmailVerification, "verifiedAt" | "school"> | null) {
  if (!record?.verifiedAt || !record.school) {
    return { status: "UNVERIFIED", school: null, verifiedAt: null };
  }
  const { id, name } = record.school;
  return { status: "VERIFIED", school: { id, name }, verifiedAt: record.verifiedAt.toISOString() };
}

export function privateAccountDto(account: Account) {
  return {
    id: account.id, email: account.email, displayName: account.displayName, role: account.role,
    avatarUrl: account.avatarUrl ?? null, declaredSchool: account.declaredSchool ? { id: account.declaredSchool.id, name: account.declaredSchool.name } : null,
    area: account.area ? { id: account.area.id, name: account.area.name } : null, bio: account.bio ?? null,
    phoneNumber: account.phoneNumber ?? null, address: account.address ?? null,
    schoolVerification: verificationDto(account.verification),
    createdAt: account.createdAt.toISOString(), updatedAt: account.updatedAt.toISOString(),
  };
}
