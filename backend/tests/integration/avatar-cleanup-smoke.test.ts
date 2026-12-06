import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { DataSource } from "typeorm";
import { expect, it } from "vitest";
import { Account } from "../../src/modules/accounts/business/account.entity";
import { AccountsService } from "../../src/modules/accounts/business/accounts.service";
import { AvatarCleanup } from "../../src/modules/accounts/business/avatar-cleanup.entity";
import { AvatarService } from "../../src/modules/accounts/business/avatar.service";
import type { AvatarStorage, StoredAvatar } from "../../src/modules/accounts/business/avatar-storage";
import { CloudinaryAvatarStorage } from "../../src/modules/accounts/data/cloudinary-avatar-storage";
import { ListingMedia } from "../../src/modules/listings/business/listing-media.entity";
import { AuthSession } from "../../src/modules/auth/business/auth-session.entity";
import { databaseOptions } from "../../src/shared/database/database-options";
import { loadConfig } from "../../src/shared/config/env";
import { authApp } from "../support/auth-app";

async function exercise(realProvider: boolean) {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart database");
  if (realProvider && (!config.CLOUDINARY_CLOUD_NAME || !config.CLOUDINARY_API_KEY || !config.CLOUDINARY_API_SECRET)) {
    throw new Error("Real provider smoke requires Cloudinary configuration; no fallback to mock");
  }
  const source = new DataSource(databaseOptions(config));
  await source.initialize();
  const uploaded: StoredAvatar[] = [];
  const destroyed = new Set<string>();
  const real = realProvider ? new CloudinaryAvatarStorage(config) : null;
  let failDestroy = false;
  const storage: AvatarStorage = {
    async upload(id, bytes) {
      const asset = real ? await real.upload(id, bytes) : { publicId: `avatar-fixture/${id}/${randomUUID()}`, url: `https://cdn.example.invalid/${randomUUID()}.webp` };
      uploaded.push(asset);
      return asset;
    },
    async destroy(id) {
      if (failDestroy) throw new Error("Injected destroy failure");
      if (real) await real.destroy(id);
      destroyed.add(id);
    },
  };
  let accountId: string | undefined;
  let mediaId: string | undefined;
  let app: Awaited<ReturnType<typeof authApp>> | undefined;
  try {
    const password = "provider-smoke-fixture-password";
    const account = await new AccountsService(source.getRepository(Account)).create({
      email: `avatar-smoke-${randomUUID()}@example.invalid`, password, displayName: "Avatar smoke",
    });
    accountId = account.id;
    await source.getRepository(Account).update(account.id, { bio: "Preserve smoke biography" });
    const media = await source.getRepository(ListingMedia).save({
      ownerId: account.id, state: "STAGED", publicId: `fixture-only/${randomUUID()}`,
      url: "https://cdn.example.invalid/listing-preserved.webp", width: 2, height: 2,
      expiresAt: new Date(Date.now() + 86400000), listingId: null,
    });
    mediaId = media.id;
    app = await authApp(source, [], storage);
    await app.listen({ host: "127.0.0.1", port: 0 });
    const origin = await app.getUrl();
    const loginResponse = await fetch(`${origin}/api/v1/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: account.email, password }),
    });
    expect(loginResponse.status).toBe(200);
    const token: string = (await loginResponse.json()).session.token;
    const headers = { Authorization: `Bearer ${token}` };
    const read = async () => {
      const response = await fetch(`${origin}/api/v1/accounts/me`, { headers });
      expect(response.status).toBe(200);
      return (await response.json()).account;
    };
    const put = async (background: string) => {
      const bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background } }).png().toBuffer();
      const body = new FormData();
      body.append("file", new Blob([new Uint8Array(bytes)], { type: "image/png" }), "fixture.png");
      const response = await fetch(`${origin}/api/v1/accounts/me/avatar`, { method: "PUT", headers, body });
      expect(response.status).toBe(200);
      return (await response.json()).account;
    };
    const first = await put("#ff7700");
    expect(first.avatarUrl).toBe(uploaded[0].url);
    expect((await read()).avatarUrl).toBe(first.avatarUrl);
    failDestroy = true;
    const second = await put("#0077ff");
    expect(second.avatarUrl).toBe(uploaded[1].url);
    expect(second.avatarUrl).not.toBe(first.avatarUrl);
    expect((await read()).avatarUrl).toBe(second.avatarUrl);
    expect(await source.getRepository(AvatarCleanup).countBy({ accountId })).toBe(1);
    expect(destroyed.has(uploaded[0].publicId)).toBe(false);
    failDestroy = false;
    await new AvatarService(source, storage).cleanup(accountId);
    expect(await source.getRepository(AvatarCleanup).countBy({ accountId })).toBe(0);
    expect(destroyed.has(uploaded[0].publicId)).toBe(true);
    failDestroy = true;
    const removed = await fetch(`${origin}/api/v1/accounts/me/avatar`, { method: "DELETE", headers });
    expect(removed.status).toBe(204);
    expect(await read()).toMatchObject({ id: accountId, avatarUrl: null, bio: "Preserve smoke biography" });
    // 204 confirms durable unlink even though physical provider cleanup is still pending.
    expect(await source.getRepository(AvatarCleanup).countBy({ accountId })).toBe(1);
    expect(destroyed.has(uploaded[1].publicId)).toBe(false);
    failDestroy = false;
    await new AvatarService(source, storage).cleanup(accountId);
    expect(await source.getRepository(AvatarCleanup).countBy({ accountId })).toBe(0);
    expect(destroyed.has(uploaded[1].publicId)).toBe(true);
    expect(await source.getRepository(ListingMedia).findOneByOrFail({ id: media.id })).toMatchObject({
      publicId: media.publicId, url: media.url, state: "STAGED", ownerId: accountId,
    });
    expect(await source.getRepository(Account).countBy({ id: accountId })).toBe(1);
    expect(await source.getRepository(AvatarCleanup).countBy({ accountId })).toBe(0);
    // Repeat delete must remain idempotent.
    expect((await fetch(`${origin}/api/v1/accounts/me/avatar`, { method: "DELETE", headers })).status).toBe(204);
  } finally {
    try {
      if (app) await app.close();
      // Only IDs returned for this fixture may be destroyed. Never invoke global cleanup.
      failDestroy = false;
      for (const asset of uploaded) await storage.destroy(asset.publicId);
    } finally {
      try {
        if (accountId) {
          if (mediaId) await source.getRepository(ListingMedia).delete({ id: mediaId, ownerId: accountId });
          await source.getRepository(AvatarCleanup).delete({ accountId });
          await source.getRepository(AuthSession).delete({ accountId });
          await source.getRepository(Account).delete({ id: accountId });
        }
      } finally { await source.destroy(); }
    }
  }
}

it("keeps durable avatar cleanup intents through provider failure without changing biography or listing media", () => exercise(false), 60000);
it.skipIf(process.env.RUN_CLOUDINARY_SMOKE !== "1")(
  "Cloudinary REAL: HTTP upload/read/replace/delete and scoped cleanup retry preserve biography/account/listing metadata",
  () => exercise(true), 120000,
);
