import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";
import { expect, it } from "vitest";
import { Account, AccountRole } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { School } from "../../src/modules/accounts/business/catalog.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

it("restricts school catalog CRUD to admins and protects profile references", async () => {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  const source = new DataSource(databaseOptions(config));
  await source.initialize();
  const app = await authApp(source);
  const accountIds: string[] = [];
  let schoolId: string | undefined;
  const password = "school-catalog-test-password";

  async function createActor(role: AccountRole) {
    const account = await new AccountsService(source.getRepository(Account)).create({
      email: `school-admin-${randomUUID()}@example.invalid`,
      password,
      displayName: "Catalog test actor",
    });
    accountIds.push(account.id);
    if (role === AccountRole.ADMIN) await source.getRepository(Account).update({ id: account.id }, { role });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: account.email, password } });
    expect(login.statusCode).toBe(200);
    return { accountId: account.id, headers: { authorization: `Bearer ${login.json().session.token}` } };
  }

  try {
    const member = await createActor(AccountRole.MEMBER);
    const admin = await createActor(AccountRole.ADMIN);
    const collection = "/api/v1/admin/catalog/schools";
    const code = `QA-${randomUUID()}`;
    const input = { code, name: "Trường kiểm thử danh mục" };

    expect((await app.inject({ method: "POST", url: collection, payload: input })).statusCode).toBe(401);
    const deniedCreate = await app.inject({ method: "POST", url: collection, headers: member.headers, payload: input });
    expect(deniedCreate.statusCode).toBe(403);

    const created = await app.inject({ method: "POST", url: collection, headers: admin.headers, payload: input });
    expect(created.statusCode).toBe(201);
    schoolId = created.json().item.id;
    expect(created.json().item).toMatchObject({ code: code.toUpperCase(), name: input.name });
    expect(created.headers["cache-control"]).toBe("no-store");

    const duplicate = await app.inject({ method: "POST", url: collection, headers: admin.headers, payload: input });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe("CATALOG_CODE_TAKEN");

    const updated = await app.inject({
      method: "PATCH",
      url: `${collection}/${schoolId}`,
      headers: admin.headers,
      payload: { name: "Trường kiểm thử đã cập nhật" },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().item).toMatchObject({ id: schoolId, code: code.toUpperCase(), name: "Trường kiểm thử đã cập nhật" });

    const publicList = await app.inject({ method: "GET", url: "/api/v1/catalog/schools" });
    expect(publicList.statusCode).toBe(200);
    expect(publicList.json().items).toContainEqual(updated.json().item);

    const memberUpdate = await app.inject({
      method: "PATCH",
      url: `${collection}/${schoolId}`,
      headers: member.headers,
      payload: { name: "Unauthorized update" },
    });
    const memberDelete = await app.inject({ method: "DELETE", url: `${collection}/${schoolId}`, headers: member.headers });
    expect(memberUpdate.statusCode).toBe(403);
    expect(memberDelete.statusCode).toBe(403);

    const invalid = await app.inject({ method: "POST", url: collection, headers: admin.headers, payload: { code: "bad code", name: "" } });
    expect(invalid.statusCode).toBe(400);

    const linked = await app.inject({
      method: "PATCH",
      url: "/api/v1/accounts/me",
      headers: member.headers,
      payload: { declaredSchoolId: schoolId },
    });
    expect(linked.statusCode).toBe(200);
    const blockedDelete = await app.inject({ method: "DELETE", url: `${collection}/${schoolId}`, headers: admin.headers });
    expect(blockedDelete.statusCode).toBe(409);
    expect(blockedDelete.json().error.code).toBe("CATALOG_IN_USE");

    const cleared = await app.inject({ method: "PATCH", url: "/api/v1/accounts/me", headers: member.headers, payload: { declaredSchoolId: null } });
    expect(cleared.statusCode).toBe(200);
    const deleted = await app.inject({ method: "DELETE", url: `${collection}/${schoolId}`, headers: admin.headers });
    expect(deleted.statusCode).toBe(204);
    schoolId = undefined;

    const missing = await app.inject({ method: "PATCH", url: `${collection}/${randomUUID()}`, headers: admin.headers, payload: { name: "Missing" } });
    expect(missing.statusCode).toBe(404);
  } finally {
    await app.close();
    for (const id of accountIds) {
      await source.getRepository(AuthSession).delete({ accountId: id });
      await source.getRepository(Account).delete(id);
    }
    if (schoolId) await source.getRepository(School).delete(schoolId);
    await source.destroy();
  }
}, 30000);
