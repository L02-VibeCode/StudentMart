import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import type { ListingDraftContent, ListingDraftDocument, ListingDraftStore } from "./listing-draft-store";
import { parseDraftDocument } from "./listing-draft-store";
import type { ListingImageEntry } from "./listing-media-model";
export type DraftModel = { getSnapshot(): { listing?: unknown; saved?: boolean; busy?: boolean; uncertain?:boolean }; subscribe(fn:()=>void):()=>void; draftContent():ListingDraftContent; restoreDraft(content:ListingDraftContent):Promise<void>; setCheckpoint(fn:(()=>Promise<void>)|null):void; reset():void; dirty?:()=>boolean };
export type DraftMedia = {getSnapshot():{entries:ListingImageEntry[];busy?:boolean};subscribe(fn:()=>void):()=>void;restoreEntries(entries:ListingImageEntry[]):void;reset():void};
// One serialized queue for all account-owned drafts, including logout cleanup.
export function serializeDraftStore(store:ListingDraftStore):ListingDraftStore {
 let queue=Promise.resolve();const run=<T>(operation:()=>Promise<T>)=>{const result=queue.then(operation);queue=result.then(()=>undefined,()=>undefined);return result;};
 return {read:(a,d)=>run(()=>store.read(a,d)),write:d=>run(()=>store.write(d)),remove:(a,d)=>run(()=>store.remove(a,d)),clearAccount:a=>run(()=>store.clearAccount(a))};
}
export function createListingDraftBinding(store:ListingDraftStore,auth:AuthCoordinator,draftId:string,model:DraftModel,media:DraftMedia){
 let state={status:"idle" as "idle"|"loading"|"pending"|"ready"|"saving"|"saved"|"error",message:""};let candidate:ListingDraftDocument|null=null,active:string|null=null,generation=0,paused=false,saveSequence=0;let queue=Promise.resolve();const listeners=new Set<()=>void>();
 const emit=(next:Partial<typeof state>)=>{state={...state,...next};listeners.forEach(l=>l());};
 const identity=()=>auth.getSnapshot().status==="authenticated"?auth.getSnapshot().account?.id??null:null;
 const save=async()=>{
  if(paused||!active||active!==identity()||candidate||state.status==="loading"||state.status==="idle")throw new AuthError("DRAFT_STORAGE_ERROR","Chưa sẵn sàng lưu bản nháp. Hãy thử lại trước khi gửi tin.");
  const accountId=active,n=generation,sequence=++saveSequence;
  const document:ListingDraftDocument=JSON.parse(JSON.stringify({version:1,accountId,draftId,content:model.draftContent(),images:media.getSnapshot().entries}));
  const complete=draftId==="create"?!!model.getSnapshot().listing:!!model.getSnapshot().saved;
  emit({status:"saving",message:"Đang lưu bản nháp trên thiết bị…"});
  const operation=queue.then(async()=>{if(n!==generation||accountId!==identity())return; if(complete)await store.remove(accountId,draftId);else await store.write(document);});
  queue=operation.catch(()=>undefined);
  try{await operation;if(n===generation&&sequence===saveSequence&&accountId===identity())emit({status:"saved",message:complete?"Đã xác nhận lưu trên máy chủ; bản nháp đã được xóa.":"Đã lưu bản nháp trên thiết bị."});}
  catch{if(n===generation&&sequence===saveSequence)emit({status:"error",message:"Chưa lưu được bản nháp trên thiết bị. Giữ màn hình này và thử lại; chưa bảo đảm phục hồi sau khi tắt app."});throw new AuthError("DRAFT_STORAGE_ERROR","Không lưu được bản nháp. Chưa gửi thay đổi lên máy chủ.");}
 };
 const hasChanges=()=>{
  const snap=model.getSnapshot();
  if(draftId==="create"){
   return !!snap.listing||!!model.draftContent().attempt||(model.dirty?model.dirty():true)||media.getSnapshot().entries.length>0;
  }
  const listing=model.draftContent().listing;
  const hasUnconfirmedMedia=media.getSnapshot().entries.some(entry=>entry.status!=="confirmed");
  return !!snap.saved||!!model.draftContent().attempt||(model.dirty?model.dirty():true)||hasUnconfirmedMedia||(!!listing&&media.getSnapshot().entries.length!==listing.images.length);
 };
 const clearCleanDraft=()=>{
  const accountId=active,n=generation,sequence=++saveSequence;
  if(!accountId||accountId!==identity())return;
  const operation=queue.then(async()=>{if(n!==generation||accountId!==identity())return;await store.remove(accountId,draftId);});
  queue=operation.catch(()=>undefined);
  void operation.then(()=>{if(n===generation&&sequence===saveSequence&&accountId===identity())emit({status:"ready",message:""});}).catch(()=>undefined);
 };
 const schedule=()=>{
  if(draftId!=="create"&&!model.draftContent().listing)return;
  if(paused||active!==identity()||!active||candidate||["idle","loading"].includes(state.status))return;
  if(!hasChanges()){
   if(state.status==="saved")clearCleanDraft();
   return;
  }
  void save().catch(()=>undefined);
 };
 model.setCheckpoint(save);const offModel=model.subscribe(schedule),offMedia=media.subscribe(schedule);
 const offAuth=auth.subscribe(()=>{if(active&&active!==identity()){generation++;active=null;candidate=null;emit({status:"idle",message:""});}});
 return {getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
 async open(){const accountId=identity();if(!accountId)return;if(active===accountId&&state.status!=="error")return;const n=++generation;active=accountId;paused=true;emit({status:"loading",message:"Đang kiểm tra bản nháp…"});try{const document=await store.read(accountId,draftId);if(n!==generation||identity()!==accountId)return;candidate=document?parseDraftDocument(document,accountId,draftId):null;emit({status:candidate?"pending":"ready",message:candidate?"Có bản nháp trên thiết bị. Phục hồi hoặc bỏ nháp trước khi soạn tiếp.":""});}catch{if(n===generation){emit({status:"error",message:"Không đọc được bản nháp hoặc bản nháp đã hỏng. Thử lại hoặc bỏ bản nháp để tiếp tục."});}}finally{if(n===generation)paused=false;}},
 async restore(){if(model.getSnapshot().busy||media.getSnapshot().busy||!candidate||!active)return;const n=generation,document=candidate;paused=true;try{await model.restoreDraft(document.content);if(n!==generation||identity()!==active)return;media.restoreEntries(document.images);candidate=null;emit({status:"saved",message:"Đã phục hồi bản nháp. Chưa gửi thay đổi lên máy chủ."});}catch{if(n===generation)emit({status:"error",message:"Chưa phục hồi được bản nháp hoặc không còn quyền xem tin. Bản nháp vẫn được giữ; có thể thử lại hoặc bỏ nháp."});}finally{if(n===generation)paused=false;}},
 async discard(){if(model.getSnapshot().busy||media.getSnapshot().busy||candidate?.content.attempt||model.draftContent().attempt)return;const accountId=active;if(!accountId)return;paused=true;const n=generation;try{await queue;await store.remove(accountId,draftId);if(n!==generation)return;candidate=null;model.reset();media.reset();emit({status:"ready",message:"Đã bỏ bản nháp trên thiết bị."});}catch{emit({status:"error",message:"Chưa xóa được bản nháp. Hãy thử lại."});}finally{if(n===generation)paused=false;}},
 async finish(){
  const accountId=active;if(!accountId||!(draftId==="create"?model.getSnapshot().listing:model.getSnapshot().saved))return false;
  const n=generation;paused=true;
  try{await queue;await store.remove(accountId,draftId);if(n!==generation||identity()!==accountId)return false;model.reset();media.reset();active=null;candidate=null;generation++;emit({status:"idle",message:""});return true;}
  catch{emit({status:"error",message:"Chưa xóa được bản nháp đã lưu thành công. Hãy thử lưu bản nháp lần nữa để hoàn tất."});return false;}
  finally{paused=false;}
 },
 busy:()=>!!model.getSnapshot().busy||!!media.getSnapshot().busy,
 canDiscard:()=>!model.getSnapshot().busy&&!media.getSnapshot().busy&&!candidate?.content.attempt&&!model.draftContent().attempt,
 save,blocked:()=>["idle","loading","pending","error"].includes(state.status),
 dispose(){generation++;active=null;model.setCheckpoint(null);offModel();offMedia();offAuth();listeners.clear();},
 };
}
export type ListingDraftBinding=ReturnType<typeof createListingDraftBinding>;
