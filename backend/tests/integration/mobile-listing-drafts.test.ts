import "reflect-metadata";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { DataSource, In } from "typeorm";
import { expect, it, vi } from "vitest";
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
import { createListingCreateModel } from "../../../mobile/src/features/listings/business/listing-create-model";
import { createListingCreateRepository } from "../../../mobile/src/features/listings/data/listing-create-repository";

const password = "listing-create-qa-password";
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
    for (const label of ["A", "B"]) { const a = await accounts.create({ email: `listing-create-${randomUUID()}@example.invalid`, displayName: `QA ${label}`, password }); ids.push(a.id); people.push(a); }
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


import { createListingMediaModel } from "../../../mobile/src/features/listings/business/listing-media-model";
import { createListingEditModel } from "../../../mobile/src/features/listings/business/listing-edit-model";
import { createListingManageRepository } from "../../../mobile/src/features/listings/data/listing-manage-repository";
import { createListingDraftBinding, serializeDraftStore } from "../../../mobile/src/features/listings/business/listing-draft-binding";
import { parseDraftDocument, type ListingDraftStore } from "../../../mobile/src/features/listings/business/listing-draft-store";

// A new adapter/coordinator/model object is created for every runtime. Only JSON persists.
// This exercises production checkpoint/reconcile logic, not the native file-system or OS app kill.
function durableAdapter(backing: Map<string, string>) {
  let failWrites = false;
  const key = (a:string,d:string) => a + "/" + d;
  const store: ListingDraftStore = {
    async read(a,d) { const value=backing.get(key(a,d));return value?parseDraftDocument(JSON.parse(value),a,d):null; },
    async write(document) { if(failWrites)throw new Error("Injected disk full");backing.set(key(document.accountId,document.draftId),JSON.stringify(document)); },
    async remove(a,d) { backing.delete(key(a,d)); },
    async clearAccount(a) { for(const k of backing.keys())if(k.startsWith(a+"/"))backing.delete(k); },
  };
  return { store:serializeDraftStore(store), setFailure(v:boolean){failWrites=v;} };
}
function credentialAdapter() {
  let record: Credential|null=null;
  return {async read(){return record;},async write(v:Credential){record=v;},async clear(){record=null;}};
}
function mediaModel(auth:ReturnType<typeof createAuthCoordinator>) {
  return createListingMediaModel({async upload(){throw new Error("No native image upload in BUY fixture");},async remove(){}},auth,async()=>null);
}

it("recreates draft runtime after real create commit/lost ACK and reconciles the persisted key without duplicate publish",async()=>{
 const f=await fixture(),backing=new Map<string,string>(),credentials=credentialAdapter();
 let first:ReturnType<typeof createListingCreateModel>|undefined,second:ReturnType<typeof createListingCreateModel>|undefined;
 let binding1:ReturnType<typeof createListingDraftBinding>|undefined,binding2:ReturnType<typeof createListingDraftBinding>|undefined;
 let images1:ReturnType<typeof mediaModel>|undefined,images2:ReturnType<typeof mediaModel>|undefined;
 try{
  const auth1=createAuthCoordinator(createAuthApi(f.origin),credentials);await auth1.login({email:f.people[0].email,password});
  let keys=0,posts=0,lose=true;
  const transport:typeof fetch=async(url,init)=>{const response=await fetch(url,init);if(init?.method==="POST"&&String(url).endsWith("/listings")){posts++;if(lose&&response.status===201){lose=false;await response.arrayBuffer();throw new TypeError("Lost ACK after committed create");}}return response;};
  const store1=durableAdapter(backing).store;images1=mediaModel(auth1);
  first=createListingCreateModel(createListingCreateRepository(f.origin,auth1,transport),auth1,images1,()=>{keys++;return randomUUID();});
  binding1=createListingDraftBinding(store1,auth1,"create",first,images1);await binding1.open();await first.loadCatalog();
  first.set("type","BUY");first.set("title",f.common.title);first.set("description",f.common.description);first.set("categoryId",f.common.categoryId);first.set("areaId",f.common.areaId);
  await first.submit();expect(first.getSnapshot().uncertain).toBe(true);await binding1.save();
  const checkpoint=await store1.read(f.ids[0],"create");expect(checkpoint?.content.attempt?.key).toBeTruthy();
  expect(binding1.canDiscard()).toBe(false);await binding1.discard();expect((await store1.read(f.ids[0],"create"))?.content.attempt?.key).toBe(checkpoint?.content.attempt?.key);
  expect(backing.size).toBe(1);expect([...backing.values()].join("")).not.toContain(f.tokens[0]);
  binding1.dispose();first.dispose();images1.dispose();

  const auth2=createAuthCoordinator(createAuthApi(f.origin),credentials);await auth2.restore();
  const store2=durableAdapter(backing).store;images2=mediaModel(auth2);
  second=createListingCreateModel(createListingCreateRepository(f.origin,auth2,transport),auth2,images2,()=>{keys++;return randomUUID();});
  binding2=createListingDraftBinding(store2,auth2,"create",second,images2);await binding2.open();
  expect(binding2.getSnapshot().status).toBe("pending");expect(second.getSnapshot().draft.title).toBe("");expect(posts).toBe(1);
  expect(binding2.canDiscard()).toBe(false);await binding2.discard();expect(binding2.getSnapshot().status).toBe("pending");expect((await store2.read(f.ids[0],"create"))?.content.attempt?.key).toBe(checkpoint?.content.attempt?.key);
  await binding2.restore();expect(second.getSnapshot()).toMatchObject({uncertain:true,draft:{title:f.common.title}});
  await second.submit();expect(second.getSnapshot()).toMatchObject({uncertain:false,listing:{type:"BUY",owner:{id:f.ids[0]}}});
  expect(keys).toBe(1);expect(posts).toBe(1);expect((await f.source.query('SELECT id FROM "Listing" WHERE "ownerId"=$1',[f.ids[0]])).length).toBe(1);
  await binding2.save();expect(await store2.read(f.ids[0],"create")).toBeNull();
  expect(await binding2.finish()).toBe(true);await binding2.open();expect(binding2.getSnapshot().status).toBe("ready");expect(second.getSnapshot()).toMatchObject({listing:null,draft:{title:""}});
 }finally{binding1?.dispose();binding2?.dispose();first?.dispose();second?.dispose();images1?.dispose();images2?.dispose();await f.cleanup();}
},30000);

it("refuses network mutation when durable checkpoint fails and retains input for storage retry",async()=>{
 const f=await fixture(),backing=new Map<string,string>(),credentials=credentialAdapter();
 const auth=createAuthCoordinator(createAuthApi(f.origin),credentials);const images=mediaModel(auth);let posts=0;
 const transport:typeof fetch=async(url,init)=>{if(init?.method==="POST"&&String(url).endsWith("/listings"))posts++;return fetch(url,init);};
 const adapter=durableAdapter(backing),model=createListingCreateModel(createListingCreateRepository(f.origin,auth,transport),auth,images,randomUUID);
 const binding=createListingDraftBinding(adapter.store,auth,"create",model,images);
 try{
  await auth.login({email:f.people[0].email,password});await binding.open();await model.loadCatalog();
  model.set("type","BUY");model.set("title",f.common.title);model.set("description",f.common.description);model.set("categoryId",f.common.categoryId);model.set("areaId",f.common.areaId);
  await binding.save();adapter.setFailure(true);await model.submit();
  expect(posts).toBe(0);expect(model.getSnapshot().draft.title).toBe(f.common.title);await vi.waitFor(()=>expect(binding.getSnapshot().status).toBe("error"));
  adapter.setFailure(false);await binding.save();await model.submit();expect(posts).toBe(1);expect(model.getSnapshot().listing?.owner.id).toBe(f.ids[0]);
 }finally{binding.dispose();model.dispose();images.dispose();await f.cleanup();}
},30000);

it("restores an edit draft read-only when the server version changed, preserving input without overwriting latest data",async()=>{
 const f=await fixture(),backing=new Map<string,string>(),credentials=credentialAdapter();
 let model:ReturnType<typeof createListingEditModel>|undefined,binding:ReturnType<typeof createListingDraftBinding>|undefined,images:ReturnType<typeof mediaModel>|undefined;
 try{
  const created=await f.post({...f.common,type:"BUY",budget:null,mediaIds:[]});expect(created.status).toBe(201);const listing=(await created.json()).listing;
  const auth=createAuthCoordinator(createAuthApi(f.origin),credentials);await auth.login({email:f.people[0].email,password});
  const repo=createListingManageRepository(f.origin,auth),catalog=createListingCreateRepository(f.origin,auth).catalog;
  images=mediaModel(auth);model=createListingEditModel(repo,catalog,auth,images,randomUUID);binding=createListingDraftBinding(durableAdapter(backing).store,auth,"edit-"+listing.id,model,images);
  await model.open(listing.id);await binding.open();model.set("title","Unsaved local draft title");await binding.save();binding.dispose();model.dispose();images.dispose();
  await repo.update(listing.id,{...f.common,type:"BUY",budget:null,mediaIds:[],expectedVersion:1,title:"Latest server title"},randomUUID());
  const newAuth=createAuthCoordinator(createAuthApi(f.origin),credentials);await newAuth.restore();images=mediaModel(newAuth);
  const newRepo=createListingManageRepository(f.origin,newAuth);model=createListingEditModel(newRepo,catalog,newAuth,images,randomUUID);binding=createListingDraftBinding(durableAdapter(backing).store,newAuth,"edit-"+listing.id,model,images);
  await binding.open();expect(binding.getSnapshot().status).toBe("pending");await binding.restore();
  expect(model.getSnapshot()).toMatchObject({draft:{title:"Unsaved local draft title"},listing:{version:2,title:"Latest server title"}});expect(model.canEdit()).toBe(false);
  model.set("title","Attempted overwrite");await model.submit();expect((await newRepo.get(listing.id)).title).toBe("Latest server title");
  await auth.endSession();const authB=createAuthCoordinator(createAuthApi(f.origin),credentialAdapter());await authB.login({email:f.people[1].email,password});
  expect((await f.get(`/me/listings/${listing.id}`,1)).status).toBe(404);await expect(createListingManageRepository(f.origin,authB).get(listing.id)).rejects.toBeTruthy();
 }finally{binding?.dispose();model?.dispose();images?.dispose();await f.cleanup();}
},30000);

it("recreates an edit runtime after committed update/lost ACK and reconciles without repeating the mutation",async()=>{
 const f=await fixture(),backing=new Map<string,string>(),credentials=credentialAdapter();
 let model:ReturnType<typeof createListingEditModel>|undefined,binding:ReturnType<typeof createListingDraftBinding>|undefined,images:ReturnType<typeof mediaModel>|undefined;
 try{
  const created=await f.post({...f.common,type:"BUY",budget:null,mediaIds:[]});expect(created.status).toBe(201);const listing=(await created.json()).listing;
  const auth=createAuthCoordinator(createAuthApi(f.origin),credentials);await auth.login({email:f.people[0].email,password});
  let updates=0,keys=0,lose=true;
  const transport:typeof fetch=async(url,init)=>{const response=await fetch(url,init);if(init?.method==="PUT"&&String(url).endsWith("/me/listings/"+listing.id)){updates++;if(lose&&response.ok){lose=false;await response.arrayBuffer();throw new TypeError("Lost committed edit ACK");}}return response;};
  images=mediaModel(auth);const repo=createListingManageRepository(f.origin,auth,transport);
  model=createListingEditModel(repo,createListingCreateRepository(f.origin,auth).catalog,auth,images,()=>{keys++;return randomUUID();});
  binding=createListingDraftBinding(durableAdapter(backing).store,auth,"edit-"+listing.id,model,images);
  await model.open(listing.id);await binding.open();model.set("title","Durable changed listing title");await model.submit();expect(model.getSnapshot().uncertain).toBe(true);await binding.save();
  binding.dispose();model.dispose();images.dispose();

  const newAuth=createAuthCoordinator(createAuthApi(f.origin),credentials);await newAuth.restore();images=mediaModel(newAuth);
  const newRepo=createListingManageRepository(f.origin,newAuth,transport);
  model=createListingEditModel(newRepo,createListingCreateRepository(f.origin,newAuth).catalog,newAuth,images,()=>{keys++;return randomUUID();});
  binding=createListingDraftBinding(durableAdapter(backing).store,newAuth,"edit-"+listing.id,model,images);await binding.open();expect(binding.getSnapshot().status).toBe("pending");
  await binding.restore();expect(model.getSnapshot().uncertain).toBe(true);await model.submit();
  expect(model.getSnapshot()).toMatchObject({saved:true,uncertain:false,listing:{version:2,title:"Durable changed listing title"}});
  expect(keys).toBe(1);expect(updates).toBe(1);expect((await newRepo.get(listing.id)).version).toBe(2);
  await binding.save();expect(backing.size).toBe(0);
 }finally{binding?.dispose();model?.dispose();images?.dispose();await f.cleanup();}
},30000);

import { createAccountLogoutResources } from "../../../mobile/src/features/auth/business/account-logout-resources";
it("serializes logout cleanup after an in-flight draft write and never offers A's draft to B",async()=>{
 const f=await fixture(),backing=new Map<string,string>(),credentials=credentialAdapter();
 const raw=durableAdapter(backing).store;let release!:()=>void,arrived!:()=>void,hold=true;
 const gate=new Promise<void>(r=>release=r),started=new Promise<void>(r=>arrived=r);
 const store=serializeDraftStore({...raw,async write(document){if(hold){arrived();await gate;}await raw.write(document);}});
 const resources=createAccountLogoutResources();resources.register({clearPrivate:a=>store.clearAccount(a)});
 const auth=createAuthCoordinator(createAuthApi(f.origin),credentials,Date.now,resources),images=mediaModel(auth);
 const model=createListingCreateModel(createListingCreateRepository(f.origin,auth),auth,images,randomUUID),binding=createListingDraftBinding(store,auth,"create",model,images);
 try{
  await auth.login({email:f.people[0].email,password});await binding.open();model.set("title","Account A private draft");await started;
  const ending=auth.endSession();hold=false;release();await ending;expect(backing.size).toBe(0);
  await auth.login({email:f.people[1].email,password});await binding.open();
  expect(binding.getSnapshot().status).toBe("ready");expect(model.getSnapshot().draft.title).toBe("");expect(await store.read(f.ids[1],"create")).toBeNull();expect(await store.read(f.ids[0],"create")).toBeNull();
 }finally{hold=false;release();binding.dispose();model.dispose();images.dispose();await f.cleanup();}
},30000);
