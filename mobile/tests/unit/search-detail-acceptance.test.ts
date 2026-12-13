import { expect, it, vi } from "vitest";
import { createSearchModel, emptySearchFilters, filterFields, validateFilterFields, type SearchCatalog, type SearchPage, type SearchRepository } from "../../src/features/listings/business/search-model";
import type { PublicListingCard } from "../../src/features/listings/business/home-model";
import { createSearchRepository } from "../../src/features/listings/data/search-repository";
import { deferred } from "../support/auth-fixtures";
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const catalog:SearchCatalog={categories:[{id:id(1),code:"BOOKS",name:"Books"}],areas:[{id:id(2),name:"Area"}]};
const card=(n:number):PublicListingCard=>({id:id(n),type:"SELL",title:`Fixture ${n}`,coverUrl:null,price:100,budget:null,exchangeWanted:null,ownerName:"Fixture",areaName:"Area",createdAt:"2026-12-06T00:00:00Z"});
const fixture=()=>{const search=vi.fn<SearchRepository["search"]>(async()=>({items:[],nextCursor:null}));const repository:SearchRepository={catalog:vi.fn(async()=>catalog),search};return {model:createSearchModel(repository),search,repository};};
it("QA search ignores old query pages and deduplicates a stable cursor without inventing total",async()=>{
 const {model,search}=fixture();const old=deferred<SearchPage>();search.mockReturnValueOnce(old.promise).mockResolvedValueOnce({items:[card(2)],nextCursor:"page2"});
 model.open({query:"old",type:"SELL"});model.setInput("new");model.submit();await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));old.resolve({items:[card(1)],nextCursor:null});await old.promise;
 expect(model.getSnapshot().items.map(i=>i.id)).toEqual([id(2)]);expect(model.getSnapshot().total).toBeUndefined();
 search.mockResolvedValueOnce({items:[card(2),card(3)],nextCursor:"page2"});await model.loadMore();expect(model.getSnapshot().items.map(i=>i.id)).toEqual([id(2),id(3)]);expect(model.getSnapshot().nextCursor).toBeNull();model.dispose();
});
it("QA filter drafts stay detached until apply; clear/reset keep intended query and reset paging scroll",async()=>{
 const {model,search}=fixture();model.open({query:"Java",type:"BUY",categoryId:id(1),categoryName:"Books"});await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));model.rememberScroll(150);
 const fields=filterFields(model.getSnapshot().filters);fields.areaId=id(2);fields.min="100";expect(model.getSnapshot().filters.areaId).toBeNull();expect(model.getSnapshot().scrollOffset).toBe(150);
 const validated=validateFilterFields(fields,catalog);expect(validated.errors).toEqual({});model.applyFilters(validated.filters!);expect(model.getSnapshot().query).toBe("Java");expect(model.getSnapshot().scrollOffset).toBe(0);
 await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));model.clearQuery();expect(model.getSnapshot().filters).toMatchObject({type:"BUY",areaId:id(2),min:null,max:null});expect(model.getSnapshot().query).toBe("");
 await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));model.applyFilters(emptySearchFilters());expect(model.getSnapshot().filters).toEqual(emptySearchFilters());expect(search).toHaveBeenCalled();model.dispose();
});
it("QA filter validation distinguishes null, zero, unsafe integers, stale IDs and EXCHANGE range",()=>{
 const base=filterFields(emptySearchFilters()),sell={...base,type:"SELL" as const};expect(validateFilterFields(base,catalog).filters).toMatchObject({min:null,max:null});expect(validateFilterFields({...sell,min:"0",max:"0"},catalog).filters).toMatchObject({min:0,max:0});
 for(const min of ["-1","1.2","NaN","1e3","9007199254740992"]){expect(validateFilterFields({...sell,min},catalog).errors.min).toBeTruthy();}
 expect(validateFilterFields({...sell,min:"200",max:"100"},catalog).errors.max).toBeTruthy();expect(validateFilterFields({...base,categoryId:id(9)},catalog).errors.categoryId).toBeTruthy();expect(validateFilterFields({...base,areaId:id(9)},catalog).errors.areaId).toBeTruthy();
 expect(validateFilterFields({...base,type:"EXCHANGE",min:"bad",max:"-1"},catalog).filters).toMatchObject({type:"EXCHANGE",min:null,max:null});
 expect(validateFilterFields({...base,type:"BUY",min:"100",max:"200"},catalog).filters).toMatchObject({type:"BUY",min:null,max:null});
});
it("QA catalog repository loads real catalogs and builds the documented public search query",async()=>{
 const request=vi.fn(async (input: RequestInfo | URL)=>{
  const url=String(input);
  if(url.includes("/catalog/areas"))return new Response(JSON.stringify({items:catalog.areas}),{status:200});
  if(url.includes("/catalog/listing-categories"))return new Response(JSON.stringify({items:catalog.categories}),{status:200});
  if(url.includes("/listings?"))return new Response(JSON.stringify({items:[],nextCursor:null}),{status:200});
  return new Response(JSON.stringify({error:{code:"NOT_FOUND",message:"x",requestId:"r"}}),{status:404});
 });const repo=createSearchRepository("http://api.invalid/",request as typeof fetch);
 expect(await repo.catalog()).toEqual(catalog);
 await repo.search({query:"Java",filters:{...emptySearchFilters(),type:"SELL",categoryId:id(1),areaId:id(2),min:100,max:200}},null);
 expect(request.mock.calls.at(-1)?.[0]).toBe(`http://api.invalid/api/v1/listings?limit=20&q=Java&type=SELL&categoryId=${id(1)}&areaId=${id(2)}&minPrice=100&maxPrice=200`);
 await repo.search({query:"",filters:emptySearchFilters()},null);
 expect(request.mock.calls.at(-1)?.[0]).toBe("http://api.invalid/api/v1/listings?limit=20");
 await repo.search({query:"Java",filters:{...emptySearchFilters(),type:"BUY",min:100,max:200}},"next");
 expect(request.mock.calls.at(-1)?.[0]).toBe("http://api.invalid/api/v1/listings?limit=20&q=Java&type=BUY&cursor=next");
});
it("QA search preserves loaded results on page failure and retries only the cursor page",async()=>{
 const {model,search}=fixture();search.mockResolvedValueOnce({items:[card(1)],nextCursor:"next"});model.open({query:"Java",type:"SELL"});await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));
 search.mockRejectedValueOnce(new Error("offline"));await model.loadMore();expect(model.getSnapshot()).toMatchObject({pageError:true,nextCursor:"next"});expect(model.getSnapshot().items).toHaveLength(1);
 search.mockResolvedValueOnce({items:[card(2)],nextCursor:null});await model.loadMore();expect(search.mock.calls.at(-1)?.[1]).toBe("next");expect(model.getSnapshot().items).toHaveLength(2);model.dispose();
});import { createListingDetailModel, detailAmount, detailStatus, ListingDetailError, type PublicListingDetail } from "../../src/features/listings/business/listing-detail-model";
import { createListingDetailRepository } from "../../src/features/listings/data/listing-detail-repository";
const detail=(n:number):PublicListingDetail=>({id:id(n),type:"SELL",title:`Detail ${n}`,description:"Fixture description",images:[],category:{id:id(1),name:"Books"},area:{id:id(2),name:"Area"},owner:{id:id(20),displayName:"Owner",avatarUrl:null},lifecycle:{status:"OPEN",completion:null},price:100,budget:null,exchangeWanted:null,condition:"USED_GOOD",createdAt:"2026-12-06T00:00:00Z",updatedAt:"2026-12-06T00:00:00Z"});
it("QA detail clears the previous listing during ID changes and drops old responses",async()=>{
 const old=deferred<PublicListingDetail>();const get=vi.fn(async()=>detail(2)).mockReturnValueOnce(old.promise);const model=createListingDetailModel({get});const first=model.load(id(1));const second=model.load(id(2));expect(model.getSnapshot()).toMatchObject({id:id(2),listing:null,status:"loading"});await second;old.resolve(detail(1));await first;expect(model.getSnapshot().listing?.id).toBe(id(2));model.dispose();
});
it("QA detail never treats closed or removed as open when rechecking contact eligibility",async()=>{
 const get=vi.fn(async()=>detail(1));const model=createListingDetailModel({get});await model.load(id(1));get.mockResolvedValueOnce({...detail(1),lifecycle:{status:"CLOSED",completion:null}});expect(await model.recheck(id(1))).toBe(false);expect(model.getSnapshot().listing?.lifecycle.status).toBe("CLOSED");
 get.mockResolvedValueOnce({...detail(1),lifecycle:{status:"REMOVED",completion:null}});await model.load(id(1));expect(model.getSnapshot()).toMatchObject({status:"removed",listing:null});expect(await model.recheck(id(2))).toBe(false);model.dispose();
});
it("QA detail amount and lifecycle labels preserve null budget and distinct completion reasons",()=>{
 expect(detailAmount({...detail(1),type:"BUY",price:null,budget:null})).toBe("Chưa khai báo ngân sách");expect(detailAmount({...detail(1),type:"EXCHANGE",price:null,exchangeWanted:"Books"})).toContain("Books");
 expect(detailStatus({...detail(1),lifecycle:{status:"COMPLETED",completion:"SOLD"}})).toBe("Đã bán");expect(detailStatus({...detail(1),lifecycle:{status:"COMPLETED",completion:"FOUND"}})).toBe("Đã tìm được");expect(detailStatus({...detail(1),lifecycle:{status:"COMPLETED",completion:"EXCHANGED"}})).toBe("Đã trao đổi");expect(detailStatus({...detail(1),lifecycle:{status:"CLOSED",completion:null}})).toBe("Đã đóng");
});
it("QA detail repository reads the public endpoint and maps 404/403; model separates missing/forbidden/network errors",async()=>{
 const wire={id:id(1),type:"SELL",title:"Fixture detail",description:"Fixture description",images:[],category:{id:id(1),name:"Books"},area:{id:id(2),name:"Area"},owner:{id:id(20),displayName:"Owner",avatarUrl:null},lifecycle:{status:"OPEN",completion:null},price:100,budget:null,exchangeWanted:null,condition:"USED_GOOD",createdAt:"2026-12-06T00:00:00.000Z",updatedAt:"2026-12-06T00:00:00.000Z"};
 const request=vi.fn<typeof fetch>(async ()=>new Response(JSON.stringify({listing:wire}),{status:200}));
 const repo=createListingDetailRepository("http://api.invalid/",request as typeof fetch);
 expect(await repo.get(id(1))).toMatchObject({id:id(1),type:"SELL",price:100,lifecycle:{status:"OPEN",completion:null}});
 expect(request.mock.calls[0]?.[0]).toBe(`http://api.invalid/api/v1/listings/${id(1)}`);
 request.mockResolvedValueOnce(new Response(JSON.stringify({error:{code:"NOT_FOUND",message:"x",requestId:"r"}}),{status:404}));
 await expect(repo.get(id(1))).rejects.toMatchObject({code:"NOT_FOUND"});
 request.mockResolvedValueOnce(new Response(JSON.stringify({error:{code:"FORBIDDEN",message:"x",requestId:"r"}}),{status:403}));
 await expect(repo.get(id(1))).rejects.toMatchObject({code:"FORBIDDEN"});
 const get=vi.fn(async()=>detail(1));const fixture=createListingDetailModel({get});for(const [code,status] of [["NOT_FOUND","not-found"],["FORBIDDEN","forbidden"],["REMOVED","removed"]] as const){get.mockRejectedValueOnce(new ListingDetailError(code,"fixture"));await fixture.load(id(1));expect(fixture.getSnapshot()).toMatchObject({status,listing:null});}
 get.mockResolvedValueOnce(detail(2));await fixture.load(id(1));expect(fixture.getSnapshot()).toMatchObject({status:"error",listing:null});fixture.dispose();
});
it("QA leaving detail during pending contact recheck invalidates the old lease",async()=>{
 const late=deferred<PublicListingDetail>();const get=vi.fn(async()=>detail(1));const model=createListingDetailModel({get});await model.load(id(1));get.mockReturnValueOnce(late.promise);const checking=model.recheck(id(1));model.reset();late.resolve(detail(1));expect(await checking).toBe(false);expect(model.getSnapshot()).toMatchObject({status:"idle",id:"",listing:null});model.dispose();
});
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createSessionNavigation } from "../../src/navigation/session-navigation";
import { unavailableListings } from "../../src/features/listings/business/listing-gateway";
it("QA Filter cancel and Detail back preserve the current search model state through production navigation",async()=>{
 const auth=createAuthCoordinator({login:vi.fn(),me:vi.fn(),logout:vi.fn()},{async read(){return null;},async write(){},async clear(){}});const navigation=createSessionNavigation(auth,unavailableListings);const {model}=fixture();const intent={query:"Java",type:"BUY" as const,categoryId:id(1),categoryName:"Books"};
 model.open(intent);navigation.openHomeSearch(intent);await vi.waitFor(()=>expect(model.getSnapshot().status).toBe("ready"));model.rememberScroll(250);const before={...model.getSnapshot().filters};navigation.openFilters();expect(navigation.getSnapshot().route.name).toBe("search-filter");navigation.closeFilters();expect(navigation.getSnapshot().route.name).toBe("home-search");expect(model.getSnapshot()).toMatchObject({query:"Java",filters:before,scrollOffset:250});
 navigation.openListing(id(99));navigation.backFromListing();expect(navigation.getSnapshot().route.name).toBe("home-search");expect(model.getSnapshot()).toMatchObject({query:"Java",filters:before,scrollOffset:250});navigation.dispose();model.dispose();
});
