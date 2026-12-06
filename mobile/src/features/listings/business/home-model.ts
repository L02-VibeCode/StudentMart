export type HomeListingType = "SELL" | "BUY" | "EXCHANGE";
export type HomeSearchIntent={query:string;type:HomeListingType;categoryId?:string;categoryName?:string};
export type HomeCategory = { id: string; code: string; name: string };
/** Internal read-model port, pending the public #48 contract. Not an invented HTTP API. */
export type PublicListingCard = {
 id: string; type: HomeListingType; title: string; coverUrl: string | null;
 price: number | null; budget: number | null; exchangeWanted: string | null;
 ownerName: string; areaName: string; createdAt: string;
};
export type HomeFeedPage = { items: PublicListingCard[]; nextCursor: string | null };
export interface HomeRepository {
 categories(): Promise<HomeCategory[]>;
 feed(query: { type: HomeListingType; cursor: string | null }): Promise<HomeFeedPage>;
}
export class HomeUnavailableError extends Error {}
export const featuredCategoryCodes = ["PHONES_TABLETS", "BOOKS", "HOME_APPLIANCES", "ROOM_FURNITURE", "CLOTHING_ACCESSORIES", "OTHER_STUDENT_GOODS"] as const;
export function featuredCategories(categories: HomeCategory[]) {
 return featuredCategoryCodes.flatMap(code => categories.filter(category => category.code === code));
}
export function listingAmount(item: PublicListingCard) {
 const money = (value: number) => value.toLocaleString("vi-VN") + "đ";
 return item.type === "SELL" ? item.price === null ? "Chưa có giá" : money(item.price)
 : item.type === "BUY" ? item.budget === null ? "Chưa nêu ngân sách" : "Ngân sách ≤ " + money(item.budget)
 : item.exchangeWanted?.trim() ? "Đổi: " + item.exchangeWanted : "Trao đổi";
}
export function createHomeModel(repository: HomeRepository) {
 let state = { query: "", type: "SELL" as HomeListingType, categories: [] as HomeCategory[], catalogStatus: "idle" as "idle"|"loading"|"ready"|"error", items: [] as PublicListingCard[], feedStatus: "idle" as "idle"|"loading"|"ready"|"error"|"unavailable", nextCursor: null as string|null, loadingMore: false, pageError: false };
 let generation=0, catalogGeneration=0; const listeners=new Set<()=>void>();
 const update=(next:Partial<typeof state>)=>{state={...state,...next};listeners.forEach(listener=>listener());};
 const load=async(append=false)=>{
  if (append && (!state.nextCursor || state.loadingMore || state.feedStatus!=="ready")) return;
  const n=append?generation:++generation, type=state.type, cursor=append?state.nextCursor:null;
  if(append) update({loadingMore:true,pageError:false}); else update({feedStatus:"loading",nextCursor:null,loadingMore:false,pageError:false});
  try {
   const page=await repository.feed({type,cursor});
   if(n!==generation || type!==state.type)return;
   const seen=new Set<string>(); const items=(append?[...state.items,...page.items]:page.items).filter(item=>item.type===type&&!seen.has(item.id)&&!!seen.add(item.id));
   update({items,nextCursor:page.nextCursor===cursor?null:page.nextCursor,feedStatus:"ready"});
  }catch(error){if(n===generation)update(append?{pageError:true}:{feedStatus:error instanceof HomeUnavailableError?"unavailable":"error"});}
  finally{if(n===generation)update({loadingMore:false});}
 };
 return {
 getSnapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
 async loadCategories(){const n=++catalogGeneration;update({catalogStatus:"loading"});try{const categories=await repository.categories();if(n===catalogGeneration)update({categories,catalogStatus:"ready"});}catch{if(n===catalogGeneration)update({catalogStatus:"error"});}},
 setQuery(query:string){update({query:query.slice(0,120)});},
 load,refresh:()=>load(),loadMore:()=>load(true),
 selectType(type:HomeListingType){if(type===state.type)return;update({type,items:[],nextCursor:null});void load();},
 dispose(){generation++;catalogGeneration++;listeners.clear();}
 };
}
export type HomeModel=ReturnType<typeof createHomeModel>;
