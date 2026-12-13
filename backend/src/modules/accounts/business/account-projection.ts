import type { PublicAccount } from "./accounts.service";

export function privateAccountDto(account: PublicAccount) {
  return {
    id: account.id, email: account.email, displayName: account.displayName, role: account.role,
    avatarUrl: account.avatarUrl ?? null, declaredSchool: account.declaredSchool ? { id: account.declaredSchool.id, name: account.declaredSchool.name } : null,
    area: account.area ? { id: account.area.id, name: account.area.name } : null, bio: account.bio ?? null,
    schoolVerification: account.verifiedSchool && account.schoolVerifiedAt
      ? { status: "VERIFIED" as const, school: { id: account.verifiedSchool.id, name: account.verifiedSchool.name }, verifiedAt: account.schoolVerifiedAt.toISOString() }
      : { status: "UNVERIFIED" as const, school: null, verifiedAt: null },
    createdAt: account.createdAt.toISOString(), updatedAt: account.updatedAt.toISOString(),
  };
}
