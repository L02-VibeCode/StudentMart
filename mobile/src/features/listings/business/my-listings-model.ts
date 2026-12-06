import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import type { OwnListing } from "./listing-create";
import type { ListingManageRepository } from "./listing-manage";
export function createMyListingsModel(repository:ListingManageRepository,auth:AuthCoordinator){
 let state={items:[] as OwnListing[],status:"OPEN",nextCursor:null as string|null,busy:false,loaded:false,message:""},generation=0;const listeners=new Set<()=>void>();let owner=auth.getSnapshot();
 const update=(v:Partial<typeof state>)=>{state={...state,...v};listeners.forEach(l=>l());};
 const reset=()=>{generation++;update({items:[],nextCursor:null,busy:false,loaded:false,message:""});};
 const off=auth.subscribe(()=>{const n=auth.getSnapshot();if(n.epoch!==owner.epoch||n.account?.id!==owner.account?.id||n.status!=="authenticated")reset();owner=n;});
 async function load(more=false){if(state.busy||(more&&!state.nextCursor))return;const n=generation;update({busy:true,message:""});try{const page=await repository.list(state.status,more?state.nextCursor!:undefined);if(n!==generation)return;const items=more?[...state.items,...page.items]:page.items;update({items:[...new Map(items.map(i=>[i.id,i])).values()],nextCursor:page.nextCursor,loaded:true});}catch{if(n===generation)update({message:"Chưa tải được tin của bạn. Vui lòng thử lại."});}finally{if(n===generation)update({busy:false});}}
 return{getSnapshot:()=>state,subscribe(l:()=>void){listeners.add(l);return()=>{listeners.delete(l);};},load,reset,filter(status:string){generation++;update({status,items:[],nextCursor:null,busy:false,loaded:false});void load();},dispose(){reset();off();listeners.clear();}};
}
