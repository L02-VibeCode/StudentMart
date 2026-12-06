import { beforeEach, expect, it, vi } from "vitest";
import { createNativeListingDraftStore } from "../../src/features/listings/data/native-listing-draft-store";
import { emptyListingDraft } from "../../src/features/listings/business/listing-create";
import type { ListingDraftDocument } from "../../src/features/listings/business/listing-draft-store";
const fs=vi.hoisted(()=>({files:new Map<string,string>(),dirs:new Set<string>(),writeFailure:false,copyFailure:false,seq:0}));
vi.mock("expo-crypto",()=>({randomUUID:()=>String(++fs.seq)}));
vi.mock("expo-file-system",()=>{
 const uri=(parts:unknown[])=>parts.map(p=>typeof p==="string"?p:(p as {uri:string}).uri).join("/");
 class File {
 uri:string;constructor(...parts:unknown[]){this.uri=uri(parts);}get name(){return this.uri.split("/").at(-1)!;}get exists(){return fs.files.has(this.uri);}
 create(){if(this.exists)throw Error("already exists");fs.files.set(this.uri,"");}async write(value:string){if(fs.writeFailure)throw Error("disk full");fs.files.set(this.uri,value);}async text(){return fs.files.get(this.uri)!;}
 copy(target:File){if(fs.copyFailure||target.exists)throw Error("copy failed");fs.files.set(target.uri,fs.files.get(this.uri)!);}
 move(target:File){if(target.exists)throw Error("target exists");fs.files.set(target.uri,fs.files.get(this.uri)!);fs.files.delete(this.uri);this.uri=target.uri;}
 delete(){fs.files.delete(this.uri);}
 }
 class Directory {
 uri:string;constructor(...parts:unknown[]){this.uri=uri(parts);}get exists(){return fs.dirs.has(this.uri);}create(){fs.dirs.add(this.uri);let parent=this.uri;while(parent.includes("/")){parent=parent.slice(0,parent.lastIndexOf("/"));fs.dirs.add(parent);}}
 list(){return [...fs.files.keys()].filter(k=>k.startsWith(this.uri+"/")&&!k.slice(this.uri.length+1).includes("/")).map(k=>new File(k));}
 delete(){for(const k of fs.files.keys())if(k.startsWith(this.uri+"/"))fs.files.delete(k);for(const k of fs.dirs)if(k===this.uri||k.startsWith(this.uri+"/"))fs.dirs.delete(k);}
 }
 return {File,Directory,Paths:{document:"file:///docs"}};
});
const draft=(title="First draft"):ListingDraftDocument=>({version:1,accountId:"account-a",draftId:"create",content:{draft:{...emptyListingDraft(),title},attempt:null,listing:null},images:[{key:"1",asset:{uri:"file:///cache/image.jpg",name:"image.jpg",mimeType:"image/jpeg"},status:"local",media:null,error:""}]});
beforeEach(()=>{fs.files.clear();fs.dirs.clear();fs.writeFailure=false;fs.copyFailure=false;fs.seq=0;fs.files.set("file:///cache/image.jpg","image bytes");});
it("repeated saves reuse durable image copy and publish immutable manifests without overwrite",async()=>{
 const store=createNativeListingDraftStore();await store.write(draft());await store.write(draft("Second draft"));
 const saved=await store.read("account-a","create");expect(saved?.content.draft.title).toBe("Second draft");expect(saved?.images[0].asset.uri).toContain("/listing-drafts-v1/account-a/create/image-");
 expect([...fs.files.keys()].filter(k=>k.includes("image-")).length).toBe(1);expect([...fs.files.keys()].filter(k=>/draft-\d+\.json$/.test(k))).toHaveLength(1);
 fs.files.delete("file:///cache/image.jpg");expect((await store.read("account-a","create"))?.images[0].status).toBe("error");
});
it("failed copy or manifest write preserves last acknowledged checkpoint",async()=>{
 const store=createNativeListingDraftStore();await store.write(draft());fs.writeFailure=true;await expect(store.write(draft("Not acknowledged"))).rejects.toThrow();fs.writeFailure=false;
 expect((await store.read("account-a","create"))?.content.draft.title).toBe("First draft");
 const next=draft("Copy failure");next.images[0].asset.uri="file:///cache/other.jpg";fs.files.set(next.images[0].asset.uri,"other");fs.copyFailure=true;await expect(store.write(next)).rejects.toThrow();
 expect((await store.read("account-a","create"))?.content.draft.title).toBe("First draft");
});
it("rejects corrupt newest manifest and scopes deletion to one account",async()=>{
 const store=createNativeListingDraftStore();await store.write(draft());const b=draft();b.accountId="account-b";await store.write(b);
 const key=[...fs.files.keys()].find(k=>k.includes("account-a")&&/draft-\d+\.json$/.test(k))!;fs.files.set(key,"corrupt");await expect(store.read("account-a","create")).rejects.toThrow();
 await store.clearAccount("account-a");expect(await store.read("account-a","create")).toBeNull();expect(await store.read("account-b","create")).not.toBeNull();
});
it("missing local file is rejected before checkpoint; expired media restored as retryable",async()=>{
 const store=createNativeListingDraftStore();const d=draft();fs.files.delete(d.images[0].asset.uri);await expect(store.write(d)).rejects.toThrow();
 fs.files.set(d.images[0].asset.uri,"image");d.images[0].media={id:"id",url:"https://example.invalid/image.webp",width:1,height:1,expiresAt:new Date(0).toISOString()};d.images[0].status="confirmed";await store.write(d);
 const restored=await store.read("account-a","create");expect(restored?.images[0].status).toBe("error");expect(restored?.images[0].error).not.toBe("");
});

it("serializes logout cleanup behind an already started native write",async()=>{
 const {serializeDraftStore}=await import("../../src/features/listings/business/listing-draft-binding");
 let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});const native=createNativeListingDraftStore();
 const store=serializeDraftStore({...native,async write(d){await gate;await native.write(d);}});
 const writing=store.write(draft());const clearing=store.clearAccount("account-a");release();await writing;await clearing;
 expect(await store.read("account-a","create")).toBeNull();
});
