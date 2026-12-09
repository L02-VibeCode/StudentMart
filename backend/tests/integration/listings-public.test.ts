import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { DataSource, In } from "typeorm";
import { expect, it } from "vitest";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { Area } from "../../src/modules/accounts/business/catalog.entity";
import { ListingMedia } from "../../src/modules/listings/business/listing-media.entity";
import { loadConfig } from "../../src/shared/config/env";
import { databaseOptions } from "../../src/shared/database/database-options";
import { authApp } from "../support/auth-app";

const password = "public-listing-qa-password";

async function fixture() {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") {
    throw new Error("Requires student-mart");
  }
  const source = new DataSource(databaseOptions(config));
  await source.initialize();
  const app = await authApp(source);
  const accountIds: string[] = [];
  const categoryId = randomUUID();
  const areaId = randomUUID();
  const cleanup = async () => {
    await app.close();
    try {
      if (accountIds.length) {
        await source.query('DELETE FROM "ListingImage" WHERE "listingId" IN (SELECT id FROM "Listing" WHERE "ownerId" = ANY($1::uuid[]))', [accountIds]);
        await source.query('DELETE FROM "ListingMutation" WHERE "actorId" = ANY($1::uuid[])', [accountIds]);
        await source.getRepository(ListingMedia).update({ ownerId: In(accountIds) }, { listingId: null, state: "STAGED" });
        await source.query('DELETE FROM "Listing" WHERE "ownerId" = ANY($1::uuid[])', [accountIds]);
        await source.getRepository(ListingMedia).delete({ ownerId: In(accountIds) });
        await source.getRepository(AuthSession).delete({ accountId: In(accountIds) });
        await source.getRepository(Account).delete({ id: In(accountIds) });
      }
      await source.query('DELETE FROM "ListingCategory" WHERE id=$1', [categoryId]);
      await source.getRepository(Area).delete(areaId);
    } finally {
      await source.destroy();
    }
  };
  try {
    const accounts = new AccountsService(source.getRepository(Account));
    const owner = await accounts.create({
      email: `public-listing-${randomUUID()}@example.invalid`,
      displayName: "Public fixture owner",
      password,
    });
    accountIds.push(owner.id);
    await source.getRepository(Area).save({ id: areaId, code: `public-${randomUUID()}`, name: "Synthetic public area" });
    await source.query('INSERT INTO "ListingCategory" (id,code,name) VALUES ($1,$2,$3)', [
      categoryId,
      `public-${randomUUID()}`,
      "Synthetic public category",
    ]);
    await app.listen({ host: "127.0.0.1", port: 0 });
    const origin = await app.getUrl();
    const login = await fetch(`${origin}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: owner.email, password }),
    });
    expect(login.status).toBe(200);
    const token = (await login.json()).session.token as string;
    const media = async () => source.getRepository(ListingMedia).save(source.getRepository(ListingMedia).create({
      ownerId: owner.id,
      state: "STAGED",
      publicId: `fixture-only/${randomUUID()}`,
      url: "https://cdn.example.invalid/public-fixture.webp",
      width: 3,
      height: 2,
      expiresAt: new Date(Date.now() + 3600000),
      listingId: null,
    }));
    const create = async (type: "SELL" | "BUY" | "EXCHANGE", title: string, extra: Record<string, unknown> = {}) => {
      const image = type === "BUY" ? null : await media();
      const body = {
        title,
        description: "Synthetic public listing description",
        categoryId,
        areaId,
        type,
        ...(type === "SELL" ? { price: 85000, condition: "USED_GOOD" } : {}),
        ...(type === "BUY" ? { budget: null } : {}),
        ...(type === "EXCHANGE" ? { condition: "USED_FAIR", exchangeWanted: "Synthetic exchange request" } : {}),
        mediaIds: image ? [image.id] : [],
      };
      const response = await fetch(`${origin}/api/v1/listings`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID(),
        },
        body: JSON.stringify({ ...body, ...extra }),
      });
      expect(response.status).toBe(201);
      return (await response.json()).listing as { id: string; version: number };
    };
    return { source, origin, owner, token, categoryId, areaId, create, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

it("serves public OPEN listing pages with stable filter-bound cursor and all listing types", async () => {
  const f = await fixture();
  try {
    const sell = await f.create("SELL", "Synthetic public book");
    const buy = await f.create("BUY", "Synthetic public desk wanted");
    const exchange = await f.create("EXCHANGE", "Synthetic public exchange");
    const pageResponse = await fetch(`${f.origin}/api/v1/listings?limit=1`);
    expect(pageResponse.status).toBe(200);
    const first = await pageResponse.json();
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).toBeTruthy();
    const next = await fetch(`${f.origin}/api/v1/listings?limit=1&cursor=${encodeURIComponent(first.nextCursor)}`);
    expect(next.status).toBe(200);
    const second = await next.json();
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect((await fetch(`${f.origin}/api/v1/listings?limit=1&q=desk&cursor=${encodeURIComponent(first.nextCursor)}`)).status).toBe(400);

    const search = await fetch(`${f.origin}/api/v1/listings?q=desk&type=BUY&areaId=${f.areaId}`);
    expect(search.status).toBe(200);
    expect((await search.json()).items.map((item: { id: string }) => item.id)).toEqual([buy.id]);
    const price = await fetch(`${f.origin}/api/v1/listings?minPrice=80000&maxPrice=90000`);
    expect((await price.json()).items.map((item: { id: string }) => item.id)).toContain(sell.id);
    const priceWithBuyType = await fetch(`${f.origin}/api/v1/listings?type=BUY&minPrice=1`);
    expect((await priceWithBuyType.json()).items).toEqual([]);
    const exchangePage = await fetch(`${f.origin}/api/v1/listings?type=EXCHANGE`);
    const exchangeBody = await exchangePage.json();
    expect(exchangeBody.items[0]).toMatchObject({
      id: exchange.id,
      exchangeWanted: "Synthetic exchange request",
      category: { id: f.categoryId, name: "Synthetic public category" },
      area: { id: f.areaId, name: "Synthetic public area" },
      owner: { id: f.owner.id, displayName: "Public fixture owner" },
    });
    expect(JSON.stringify(exchangeBody)).not.toMatch(/email|password|publicId|loginDisabledAt/);
    expect((await fetch(`${f.origin}/api/v1/listings?minPrice=90000&maxPrice=80000`)).status).toBe(400);
    expect((await fetch(`${f.origin}/api/v1/listings?ownerId=${f.owner.id}`)).status).toBe(400);
  } finally {
    await f.cleanup();
  }
}, 30000);

it("returns public detail only while OPEN and does not expose private owner or storage fields", async () => {
  const f = await fixture();
  try {
    const listing = await f.create("SELL", "Synthetic detail listing");
    const detailResponse = await fetch(`${f.origin}/api/v1/listings/${listing.id}`);
    expect(detailResponse.status).toBe(200);
    expect(detailResponse.headers.get("cache-control")).toBe("no-store");
    const detail = (await detailResponse.json()).listing;
    expect(detail).toMatchObject({
      id: listing.id,
      type: "SELL",
      lifecycle: { status: "OPEN", completion: null },
      owner: { id: f.owner.id, displayName: "Public fixture owner", avatarUrl: null },
      category: { id: f.categoryId, name: "Synthetic public category" },
      area: { id: f.areaId, name: "Synthetic public area" },
      images: [{ url: "https://cdn.example.invalid/public-fixture.webp", width: 3, height: 2 }],
    });
    expect(JSON.stringify(detail)).not.toMatch(/email|password|publicId|loginDisabledAt|role/);
    expect((await fetch(`${f.origin}/api/v1/listings/${randomUUID()}`)).status).toBe(404);
    expect((await fetch(`${f.origin}/api/v1/listings/not-a-uuid`)).status).toBe(400);

    const close = await fetch(`${f.origin}/api/v1/me/listings/${listing.id}/transitions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${f.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ action: "CLOSE", expectedVersion: listing.version }),
    });
    expect(close.status).toBe(200);
    expect((await fetch(`${f.origin}/api/v1/listings/${listing.id}`)).status).toBe(404);
  } finally {
    await f.cleanup();
  }
}, 30000);
