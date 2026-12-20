import { expect, it } from "vitest";
import { toPublicUserProfile } from "../../src/modules/users/business/users.service";

it("projects only public-safe user fields and excludes email, phone, address, and credentials", () => {
  const account = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "private@hcmus.edu.vn",
    passwordHash: "scrypt$secret",
    phoneNumber: "0901234567",
    address: "Room 101 Private",
    role: "MEMBER",
    displayName: "Nguyễn Khang Nguyên",
    avatarUrl: "https://example.invalid/avatar.webp",
    bio: "Sinh viên CNTT",
    area: { id: "00000000-0000-4000-8000-000000000002", name: "KTX Khu A" } as any,
    verification: {
      verifiedAt: new Date("2026-12-20T00:00:00.000Z"),
      school: { id: "00000000-0000-4000-8000-000000000003", name: "ĐH Khoa học Tự nhiên" },
    } as any,
  };

  const dto = toPublicUserProfile(account, []);
  expect(dto).toEqual({
    id: account.id,
    displayName: "Nguyễn Khang Nguyên",
    avatarUrl: "https://example.invalid/avatar.webp",
    bio: "Sinh viên CNTT",
    area: { id: "00000000-0000-4000-8000-000000000002", name: "KTX Khu A" },
    schoolVerification: {
      status: "VERIFIED",
      school: { id: "00000000-0000-4000-8000-000000000003", name: "ĐH Khoa học Tự nhiên" },
    },
    listings: [],
  });

  const serialized = JSON.stringify(dto);
  expect(serialized).not.toContain("private@hcmus.edu.vn");
  expect(serialized).not.toContain("scrypt");
  expect(serialized).not.toContain("0901234567");
  expect(serialized).not.toContain("Room 101 Private");
  expect(serialized).not.toContain("verifiedAt");
});
