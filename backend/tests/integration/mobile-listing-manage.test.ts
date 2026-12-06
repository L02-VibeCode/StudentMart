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
import { createAuthApi } from "../../../mobile/src/features/auth/data/auth-api";
import { createAuthCoordinator } from "../../../mobile/src/features/auth/business/auth-coordinator";
import type { Credential } from "../../../mobile/src/features/auth/business/auth";
import { createListingCreateRepository } from "../../../mobile/src/features/listings/data/listing-create-repository";
import { createListingEditModel, createListingActionsModel } from "../../../mobile/src/features/listings/business/listing-edit-model";
import { createListingManageRepository } from "../../../mobile/src/features/listings/data/listing-manage-repository";

const password = "listing-manage-qa-password";
async function fixture() {
  const config = loadConfig();
  if (!config.DATABASE_URL || new URL(config.DATABASE_URL).pathname !== "/student-mart") throw new Error("Requires student-mart");
  const source = new DataSource(databaseOptions(config)); await source.initialize();
  const app = await authApp(source); const ids: string[] = []; const catalogId = randomUUID(), areaId = randomUUID();
  const cleanup = async () => {
    await app.close();
    try {
      // Only UUID-scoped fixtures created by this test are removed; never reset user data.
      if (ids.length) {
        await source.query('DELETE FROM "ListingImage" WHERE "listingId" IN (SELECT id FROM "Listing" WHERE "ownerId" = ANY($1::uuid[]))', [ids]);
        await source.query('DELETE FROM "ListingMutation" WHERE "actorId" = ANY($1::uuid[])', [ids]);
        await source.getRepository(ListingMedia).update({ ownerId: In(ids) }, { listingId: null, state: "STAGED" });
        await source.query('DELETE FROM "Listing" WHERE "ownerId" = ANY($1::uuid[])', [ids]);
        await source.getRepository(ListingMedia).delete({ ownerId: In(ids) });
        await source.getRepository(AuthSession).delete({ accountId: In(ids) });
        await source.getRepository(Account).delete({ id: In(ids) });
      }
      await source.query('DELETE FROM "ListingCategory" WHERE id=$1', [catalogId]);
      await source.getRepository(Area).delete(areaId);
    } finally { await source.destroy(); }
  };
  try {
    const accounts = new AccountsService(source.getRepository(Account)); const people = [];
    for (const label of ["A", "B"]) { const a = await accounts.create({ email: `listing-manage-${randomUUID()}@example.invalid`, displayName: `QA ${label}`, password }); ids.push(a.id); people.push(a); }
    await source.getRepository(Area).save({ id: areaId, code: `qa-${randomUUID()}`, name: "Synthetic QA area" });
    await source.query('INSERT INTO "ListingCategory" (id,code,name) VALUES ($1,$2,$3)', [catalogId, `qa-${randomUUID()}`, "Synthetic QA category"]);
    await app.listen({ host: "127.0.0.1", port: 0 }); const origin = await app.getUrl();
    const login = async (index: number) => { const response = await fetch(`${origin}/api/v1/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: people[index].email, password }) }); expect(response.status).toBe(200); return (await response.json()).session.token as string; };
    const tokens = await Promise.all([login(0), login(1)]);
    const post = (body: unknown, key = randomUUID(), index = 0) => fetch(`${origin}/api/v1/listings`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens[index]}`, "Idempotency-Key": key }, body: JSON.stringify(body) });
    const common = { title: "Synthetic listing fixture", description: "Synthetic QA fixture only", categoryId: catalogId, areaId };
    const media = async (owner = 0) => source.getRepository(ListingMedia).save(source.getRepository(ListingMedia).create({ ownerId: ids[owner], state: "STAGED", publicId: `fixture-only/${randomUUID()}`, url: "https://cdn.example.invalid/fixture.webp", width: 3, height: 2, expiresAt: new Date(Date.now() + 3600000), listingId: null }));
    const get = (path: string, index = 0) => fetch(`${origin}/api/v1${path}`, { headers: { Authorization: `Bearer ${tokens[index]}` } });
    return { source, app, ids, people, tokens, origin, common, post, media, get, cleanup };
  } catch (error) { await cleanup(); throw error; }
}

it("paginates only current actor listings and binds cursors to actor/filter", async () => {
  const f = await fixture();
  try {
    const created: string[] = [];
    for (let i = 0; i < 3; i++) { const r = await f.post({ ...f.common, title: `Synthetic listing ${i}`, type: "BUY", budget: null, mediaIds: [] }); expect(r.status).toBe(201); created.push((await r.json()).listing.id); }
    const b = await f.post({ ...f.common, type: "BUY", budget: null, mediaIds: [] }, randomUUID(), 1); expect(b.status).toBe(201);
    const first = await f.get("/me/listings?limit=1&status=OPEN"); expect(first.status).toBe(200); expect(first.headers.get("cache-control")).toBe("no-store");
    const page = await first.json(); expect(page.items).toHaveLength(1); expect(created).toContain(page.items[0].id); expect(page.nextCursor).toBeTruthy();
    const cursor = encodeURIComponent(page.nextCursor);
    const second = await f.get(`/me/listings?limit=1&status=OPEN&cursor=${cursor}`); expect(second.status).toBe(200); expect((await second.json()).items[0].id).not.toBe(page.items[0].id);
    expect((await f.get(`/me/listings?limit=1&status=OPEN&cursor=${cursor}`, 1)).status).toBe(400);
    expect((await f.get(`/me/listings?limit=1&status=CLOSED&cursor=${cursor}`)).status).toBe(400);
    expect((await f.get("/me/listings?limit=51")).status).toBe(400);
    const all = await f.get("/me/listings"); const body = await all.json(); expect(body.items).toHaveLength(3); expect(JSON.stringify(body)).not.toMatch(/password|token|publicId|email/);
  } finally { await f.cleanup(); }
}, 30000);

it("updates real typed content atomically with media and optimistic version, and replays lost acknowledgement", async () => {
  const f = await fixture();
  try {
    const oldImage = await f.media(), newImage = await f.media(), foreignImage = await f.media(1);
    const initial = { ...f.common, type: "SELL", condition: "USED_GOOD", price: 100000, mediaIds: [oldImage.id] };
    const created = await f.post(initial); expect(created.status).toBe(201); const listing = (await created.json()).listing;
    const put = (body: unknown, key = randomUUID(), actor = 0) => fetch(`${f.origin}/api/v1/me/listings/${listing.id}`, { method: "PUT", headers: { Authorization: `Bearer ${f.tokens[actor]}`, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body) });
    const changed = { ...initial, title: "Updated synthetic title", price: 150000, mediaIds: [newImage.id], expectedVersion: 1 };
    const failedKey = randomUUID();
    expect((await put({ ...changed, mediaIds: [foreignImage.id] }, failedKey)).status).toBe(409);
    expect((await put({ ...changed, mediaIds: [foreignImage.id] }, failedKey)).status).toBe(409);
    const failed = await f.get(`/me/listing-submissions/${failedKey}`); expect(failed.status).toBe(200); expect((await failed.json()).submission).toMatchObject({ operation: "UPDATE", state: "FAILED", listingId: null });
    const before = (await (await f.get(`/me/listings/${listing.id}`)).json()).listing; expect(before.title).toBe(initial.title); expect(before.images[0].id).toBe(oldImage.id); expect(before.version).toBe(1);
    expect((await put(changed, randomUUID(), 1)).status).toBe(404);
    expect((await put({ ...changed, ownerId: f.ids[1] })).status).toBe(400);
    const key = randomUUID(); const saved = await put(changed, key); expect(saved.status).toBe(200); const result = await saved.json(); expect(result.listing).toMatchObject({ id: listing.id, title: changed.title, price: 150000, version: 2 }); expect(result.listing.images[0].id).toBe(newImage.id);
    const replay = await put(changed, key); expect(replay.status).toBe(200); expect(replay.headers.get("idempotency-replayed")).toBe("true"); expect((await replay.json()).listing.version).toBe(2);
    const submission = await f.get(`/me/listing-submissions/${key}`); expect(submission.status).toBe(200); expect((await submission.json()).submission).toMatchObject({ operation: "UPDATE", state: "SUCCEEDED", listingId: listing.id, resultVersion: 2 });
    expect((await f.get(`/me/listing-submissions/${key}`, 1)).status).toBe(404);
    expect((await put({ ...changed, title: "Different payload same key" }, key)).status).toBe(409);
    expect((await put(changed)).status).toBe(409);
    const after = (await (await f.get(`/me/listings/${listing.id}`)).json()).listing; expect(after).toMatchObject({ title: changed.title, version: 2 });
    expect(await f.source.getRepository(ListingMedia).findOneByOrFail({ id: newImage.id })).toMatchObject({ state: "ATTACHED", listingId: listing.id });
  } finally { await f.cleanup(); }
}, 30000);

it("completes all types with distinct labels, closes/removes safely and cannot reopen admin-removed listings", async () => {
  const f = await fixture();
  try {
    for (const type of ["SELL", "BUY", "EXCHANGE"] as const) {
      const image = type === "BUY" ? null : await f.media();
      const payload = { ...f.common, type, mediaIds: image ? [image.id] : [], ...(type === "SELL" ? { condition: "USED_GOOD", price: 100 } : type === "BUY" ? { budget: null } : { condition: "USED_FAIR", exchangeWanted: "Synthetic exchanged books" }) };
      const c = await f.post(payload); expect(c.status).toBe(201); const listing = (await c.json()).listing;
      const transition = (action: string, expectedVersion: number, key = randomUUID(), actor = 0) => fetch(`${f.origin}/api/v1/me/listings/${listing.id}/transitions`, { method: "POST", headers: { Authorization: `Bearer ${f.tokens[actor]}`, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ action, expectedVersion }) });
      expect((await transition("COMPLETE", 1, randomUUID(), 1)).status).toBe(404);
      const key = randomUUID(); const done = await transition("COMPLETE", 1, key); expect(done.status).toBe(200); expect((await done.json()).listing.lifecycle).toEqual({ status: "COMPLETED", completion: type === "SELL" ? "SOLD" : type === "BUY" ? "FOUND" : "EXCHANGED", removalActor: null });
      const replay = await transition("COMPLETE", 1, key); expect(replay.status).toBe(200); expect(replay.headers.get("idempotency-replayed")).toBe("true");
      expect((await transition("CLOSE", 2)).status).toBe(409);
      const removed = await transition("REMOVE", 2); expect(removed.status).toBe(200); expect((await removed.json()).listing.lifecycle).toEqual({ status: "REMOVED", completion: null, removalActor: "OWNER" });
      expect((await transition("REOPEN", 3)).status).toBe(400);
    }
    const c = await f.post({ ...f.common, type: "BUY", budget: null, mediaIds: [] }); const listing = (await c.json()).listing;
    await f.source.query('UPDATE "Listing" SET status=$1,"removalActor"=$2,version=version+1 WHERE id=$3', ["REMOVED", "ADMIN", listing.id]);
    const denied = await fetch(`${f.origin}/api/v1/me/listings/${listing.id}/transitions`, { method: "POST", headers: { Authorization: `Bearer ${f.tokens[0]}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID() }, body: JSON.stringify({ action: "COMPLETE", expectedVersion: 2 }) }); expect(denied.status).toBe(409);
  } finally { await f.cleanup(); }
}, 30000);
it("mobile edit keeps input offline, reconciles committed lost ACK and clears on account change", async () => {
 const f=await fixture();let record:Credential|null=null;
 const auth=createAuthCoordinator(createAuthApi(f.origin),{async read(){return record;},async write(v){record=v;},async clear(){record=null;}});
 let edit:ReturnType<typeof createListingEditModel>|undefined,actions:ReturnType<typeof createListingActionsModel>|undefined;
 try{
  const c=await f.post({...f.common,type:'BUY',budget:null,mediaIds:[]});expect(c.status).toBe(201);const listing=(await c.json()).listing;
  await auth.login({email:f.people[0].email,password});let offline=true,loseAck=true,keys=0;
  const request:typeof fetch=async(url,init)=>{if(init?.method==='PUT'&&offline)throw new TypeError('Synthetic offline');const r=await fetch(url,init);if(init?.method==='PUT'&&r.status===200&&loseAck){loseAck=false;await r.arrayBuffer();throw new TypeError('Synthetic lost ACK after commit');}return r;};
  const repository=createListingManageRepository(f.origin,auth,request),catalog=createListingCreateRepository(f.origin,auth);
  edit=createListingEditModel(repository,catalog.catalog,auth,{confirmedIds:()=>[],reset(){},prefill(){}},()=>{keys++;return randomUUID();});
  await edit.load(listing.id);await edit.loadCatalog();expect(edit.dirty()).toBe(false);
  edit.set('title','Updated through actual mobile model');await edit.submit();expect(edit.getSnapshot()).toMatchObject({uncertain:true,draft:{title:'Updated through actual mobile model'}});
  expect((await(await f.get(`/me/listings/${listing.id}`)).json()).listing.version).toBe(1);
  offline=false;await edit.submit();expect(edit.getSnapshot().uncertain).toBe(true);
  await edit.submit();expect(edit.getSnapshot()).toMatchObject({saved:true,uncertain:false,listing:{version:2,title:'Updated through actual mobile model'}});expect(keys).toBe(1);
  await edit.load(listing.id);expect(edit.getSnapshot().draft.title).toBe('Updated through actual mobile model');
  actions=createListingActionsModel(repository,auth,randomUUID);await actions.load(listing.id);await actions.act('CLOSE');expect(actions.getSnapshot().listing?.lifecycle).toEqual({status:'CLOSED',completion:null,removalActor:null});
  await auth.endSession();await auth.login({email:f.people[1].email,password});expect(edit.getSnapshot().listing).toBeNull();expect(edit.getSnapshot().draft.title).toBe('');expect(actions.getSnapshot().listing).toBeNull();
 }finally{edit?.dispose();actions?.dispose();await f.cleanup();}
},30000);
it("serializes competing writers, preserves last confirmed state and never reopens a closed listing",async()=>{
 const f=await fixture();
 try{
  const input={...f.common,type:'BUY',budget:null,mediaIds:[]};const c=await f.post(input);expect(c.status).toBe(201);const listing=(await c.json()).listing;
  const put=(title:string,key=randomUUID())=>fetch(`${f.origin}/api/v1/me/listings/${listing.id}`,{method:'PUT',headers:{Authorization:`Bearer ${f.tokens[0]}`,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({...input,title,expectedVersion:1})});
  const replies=await Promise.all([put('First concurrent writer title'),put('Second concurrent writer title')]);expect(replies.map(r=>r.status).sort()).toEqual([200,409]);
  const current=(await(await f.get(`/me/listings/${listing.id}`)).json()).listing;expect(current.version).toBe(2);expect(['First concurrent writer title','Second concurrent writer title']).toContain(current.title);
  const action=(action:string,version:number)=>fetch(`${f.origin}/api/v1/me/listings/${listing.id}/transitions`,{method:'POST',headers:{Authorization:`Bearer ${f.tokens[0]}`,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({action,expectedVersion:version})});
  const closed=await action('CLOSE',2);expect(closed.status).toBe(200);expect((await closed.json()).listing.lifecycle).toEqual({status:'CLOSED',completion:null,removalActor:null});
  const blocked=await fetch(`${f.origin}/api/v1/me/listings/${listing.id}`,{method:'PUT',headers:{Authorization:`Bearer ${f.tokens[0]}`,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({...input,title:'Forbidden overwrite after closed',expectedVersion:3})});expect(blocked.status).toBe(409);
  const removed=await action('REMOVE',3);expect(removed.status).toBe(200);expect((await removed.json()).listing.lifecycle).toEqual({status:'REMOVED',completion:null,removalActor:'OWNER'});
  expect((await action('COMPLETE',4)).status).toBe(409);
  await f.source.getRepository(AuthSession).update({accountId:f.ids[0]},{expiresAt:new Date(Date.now()-1000),createdAt:new Date(Date.now()-2000)});expect((await f.get('/me/listings')).status).toBe(401);
 }finally{await f.cleanup();}
},30000);
it("updates BUY nullable budget and EXCHANGE conditions without changing their types",async()=>{
 const f=await fixture();try{
  for(const type of ['BUY','EXCHANGE']as const){const image=type==='EXCHANGE'?await f.media():null;const original={...f.common,type,mediaIds:image?[image.id]:[],...(type==='BUY'?{budget:null}:{condition:'USED_GOOD',exchangeWanted:'Original exchange requirement'})};
   const c=await f.post(original);expect(c.status).toBe(201);const l=(await c.json()).listing;
   const updated={...original,expectedVersion:1,...(type==='BUY'?{budget:240000}:{condition:'USED_FAIR',exchangeWanted:'Updated exchange requirement'})};
   const r=await fetch(`${f.origin}/api/v1/me/listings/${l.id}`,{method:'PUT',headers:{Authorization:`Bearer ${f.tokens[0]}`,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify(updated)});expect(r.status).toBe(200);
   const stored=(await(await f.get(`/me/listings/${l.id}`)).json()).listing;expect(stored).toMatchObject({type,version:2,...(type==='BUY'?{budget:240000}:{condition:'USED_FAIR',exchangeWanted:'Updated exchange requirement'})});if(image)expect(stored.images[0].id).toBe(image.id);
  }
 }finally{await f.cleanup();}
},30000);
