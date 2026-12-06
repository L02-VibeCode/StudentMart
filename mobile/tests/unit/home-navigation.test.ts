import { expect, it, vi } from "vitest";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createSessionNavigation } from "../../src/navigation/session-navigation";
import { unavailableListings } from "../../src/features/listings/business/listing-gateway";
import { account, credential, expiresAt, now, deferred } from "../support/auth-fixtures";
import { createHomeModel, type HomeRepository, type HomeFeedPage } from "../../src/features/listings/business/home-model";
function navigationFixture(){
 const api={login:vi.fn(async()=>({account:account(),session:{token:credential().token,expiresAt}})),me:vi.fn(async()=>account()),logout:vi.fn(async()=>undefined)};
 const auth=createAuthCoordinator(api,{async read(){return null;},async write(){},async clear(){}},()=>now);
 const navigation=createSessionNavigation(auth,{...unavailableListings,checkCreate:vi.fn(async()=>undefined)});
 return {auth,navigation};
}
it("keeps public search context through cancelled private actions and uses existing login return intent",async()=>{
 const {auth,navigation}=navigationFixture();await auth.restore();
 const intent={query:"  Giáo trình  ",type:"BUY" as const,categoryId:account().id,categoryName:"Sách"};
 navigation.openHomeSearch(intent);
 expect(navigation.getSnapshot().route).toEqual({name:"home-search",search:{...intent,query:"Giáo trình"}});
 await navigation.request({action:"createListing"});expect(navigation.getSnapshot().route.name).toBe("login");
 navigation.cancelLogin();expect(navigation.getSnapshot().route.name).toBe("home-search");
 await navigation.request({action:"createListing"});await auth.login({email:account().email,password:"test-password"});
 await vi.waitFor(()=>expect(navigation.getSnapshot().route.name).toBe("compose"));
 navigation.browse();expect(navigation.getSnapshot().route).toEqual({name:"browse"});navigation.dispose();
});
it("refuses invalid public search context and drops arbitrary callback data",()=>{
 const {navigation}=navigationFixture();
 navigation.openHomeSearch({query:"test",type:"SELL",categoryId:"invalid"});expect(navigation.getSnapshot().route.name).toBe("browse");
 navigation.openHomeSearch({query:"x".repeat(121),type:"SELL"});expect(navigation.getSnapshot().route.name).toBe("browse");
 navigation.openHomeSearch({query:"Java",type:"SELL",callback:"private",token:"not-accepted"} as unknown as Parameters<typeof navigation.openHomeSearch>[0]);
 expect(navigation.getSnapshot().route).toEqual({name:"home-search",search:{query:"Java",type:"SELL"}});
 navigation.dispose();
});
it("retains cards and signals refreshing until the replacement resolves, with safe retry after refresh failure",async()=>{
 const page={items:[{id:"one",type:"SELL" as const,title:"A",coverUrl:null,price:10,budget:null,exchangeWanted:null,ownerName:"A",areaName:"B",createdAt:"2026-01-01"}],nextCursor:null};
 const repository:HomeRepository={categories:async()=>[],feed:vi.fn(async()=>page)};
 const model=createHomeModel(repository);await model.load();model.setQuery("Java");
 const late=deferred<HomeFeedPage>();vi.mocked(repository.feed).mockReturnValueOnce(late.promise);const refreshing=model.refresh();
 expect(model.getSnapshot()).toMatchObject({query:"Java",feedStatus:"loading",items:page.items});
 late.reject(new Error("offline"));await refreshing;
 expect(model.getSnapshot()).toMatchObject({feedStatus:"error",items:page.items});await model.refresh();expect(model.getSnapshot().feedStatus).toBe("ready");
 model.dispose();
});
