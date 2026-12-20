import { expect,it,vi } from "vitest";
import { createListingDraftBinding,serializeDraftStore } from "../../src/features/listings/business/listing-draft-binding";
import { createListingCreateModel } from "../../src/features/listings/business/listing-create-model";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { emptyListingDraft } from "../../src/features/listings/business/listing-create";
import type { ListingDraftDocument } from "../../src/features/listings/business/listing-draft-store";
import {account,credential,expiresAt,now,deferred} from "../support/auth-fixtures";
const id="10000000-0000-4000-8000-000000000001";
async function setup(){
 const api={login:vi.fn(async()=>({account:account(),session:{token:credential().token,expiresAt}})),me:vi.fn(async()=>account()),logout:vi.fn(async()=>undefined)};
 const auth=createAuthCoordinator(api,{async read(){return null;},async write(){},async clear(){}},()=>now);await auth.login({email:account().email,password:"password"});
 const memory=new Map<string,ListingDraftDocument>();const raw={async read(a:string,d:string){return memory.get(a+d)??null;},write:vi.fn(async(d:ListingDraftDocument)=>{memory.set(d.accountId+d.draftId,JSON.parse(JSON.stringify(d)));}),remove:vi.fn(async(a:string,d:string)=>{memory.delete(a+d);}),async clearAccount(a:string){for(const key of memory.keys())if(key.startsWith(a))memory.delete(key);}};
 const media={confirmedIds:()=>[],reset:vi.fn(),restoreEntries:vi.fn(),getSnapshot:()=>({entries:[],busy:false}),subscribe:()=>()=>undefined};
 const repo={catalog:vi.fn(async()=>({categories:[{id,name:"Category"}],areas:[{id,name:"Area"}]})),create:vi.fn(),submission:vi.fn(async()=>null),get:vi.fn()};
 const model=createListingCreateModel(repo,auth,media,()=>id);const binding=createListingDraftBinding(serializeDraftStore(raw),auth,"create",model,media);
 return{auth,memory,raw,media,repo,model,binding};
}
it("retains an unknown persisted key when discard is attempted before or after restore",async()=>{
 const {memory,raw,model,binding}=await setup();const draft={...emptyListingDraft(),type:"BUY" as const,title:"Find useful books",description:"Description",categoryId:id,areaId:id};
 const attempt={key:id,input:{type:"BUY" as const,title:draft.title,description:draft.description,categoryId:id,areaId:id,mediaIds:[],budget:null}};
 memory.set(account().id+"create",{version:1,accountId:account().id,draftId:"create",content:{draft,attempt,listing:null},images:[]});
 await binding.open();expect(binding.getSnapshot().status).toBe("pending");expect(binding.canDiscard()).toBe(false);await binding.discard();expect(raw.remove).not.toHaveBeenCalled();
 await binding.restore();expect(model.draftContent().attempt?.key).toBe(id);await binding.discard();expect(raw.remove).not.toHaveBeenCalled();expect(model.getSnapshot().uncertain).toBe(true);binding.dispose();model.dispose();
});
it("prevents discard during a live request and does not erase its checkpoint",async()=>{
 const {model,binding,repo,raw}=await setup();await binding.open();await model.loadCatalog();model.set("type","BUY");model.set("title","Find useful books");model.set("description","Description");model.set("categoryId",id);model.set("areaId",id);
 const response=deferred<never>();repo.create.mockReturnValueOnce(response.promise);const pending=model.submit();await vi.waitFor(()=>expect(repo.create).toHaveBeenCalledTimes(1));expect(binding.busy()).toBe(true);await binding.discard();expect(raw.remove).not.toHaveBeenCalled();expect(model.draftContent().attempt?.key).toBe(id);
 response.reject(new Error("Lost ACK"));await pending;expect(binding.canDiscard()).toBe(false);binding.dispose();model.dispose();
});

it("clears a confirmed draft after handoff and reopens a fresh composer",async()=>{
 const {model,binding,repo,memory}=await setup();await binding.open();await model.loadCatalog();model.set("type","BUY");model.set("title","Find useful books");model.set("description","Description");model.set("categoryId",id);model.set("areaId",id);
 repo.create.mockResolvedValueOnce({id,type:"BUY",title:"Find useful books",description:"Description",version:1,category:{id,name:"Category"},area:{id,name:"Area"},images:[],owner:{id:account().id,displayName:"Name",avatarUrl:null},lifecycle:{status:"OPEN"},budget:null});
 await model.submit();await vi.waitFor(()=>expect(binding.getSnapshot().status).toBe("saved"));expect(await binding.finish()).toBe(true);expect(model.getSnapshot().listing).toBeNull();expect(model.getSnapshot().draft.title).toBe("");expect(memory.size).toBe(0);
 await binding.open();expect(binding.getSnapshot().status).toBe("ready");expect(model.draftContent().attempt).toBeNull();binding.dispose();model.dispose();
});

it("does not save a draft when the form has no changes and removes the draft if edits are cleared",async()=>{
 const {model,binding,raw,memory}=await setup();
 await binding.open();
 await model.loadCatalog();
 expect(raw.write).not.toHaveBeenCalled();
 expect(memory.size).toBe(0);
 expect(binding.getSnapshot().status).toBe("ready");

 model.set("title","Giao trinh Giai tich");
 await vi.waitFor(()=>expect(binding.getSnapshot().status).toBe("saved"));
 expect(raw.write).toHaveBeenCalledTimes(1);
 expect(memory.size).toBe(1);

 model.set("title","");
 await vi.waitFor(()=>expect(binding.getSnapshot().status).toBe("ready"));
 expect(raw.remove).toHaveBeenCalledTimes(1);
 expect(memory.size).toBe(0);
 binding.dispose();model.dispose();
});
