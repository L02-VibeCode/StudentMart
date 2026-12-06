import { AuthError } from "../../auth/business/auth";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import type { ApiRequest } from "../../auth/data/registration-api";
import { createListingCreateRepository, parseOwnListing } from "./listing-create-repository";
import type { ListingManageRepository } from "../business/listing-manage";
export function createListingManageRepository(origin:string,auth:AuthCoordinator,request:ApiRequest=fetch):ListingManageRepository {
 const create=createListingCreateRepository(origin,auth,request);
 async function send(path:string,method="GET",input?:unknown,key?:string){return auth.runPrivate(async(token,signal)=>{
 const response=await request(`${origin}/api/v1${path}`,{method,signal,headers:{Accept:"application/json",Authorization:`Bearer ${token}`,...(input?{"Content-Type":"application/json","Idempotency-Key":key!}:{})},...(input?{body:JSON.stringify(input)}:{})});
 const body=await response.json().catch(()=>null);if(!response.ok){const code=body?.error?.code;throw new AuthError(response.status===401?"UNAUTHENTICATED":response.status===403?"FORBIDDEN":response.status===404?"NOT_FOUND":code??"SERVICE_UNAVAILABLE",response.status===409?"Tin đã thay đổi hoặc thao tác chưa xác nhận. Nội dung nhập vẫn được giữ; tải lại sau khi đối chiếu.":"Chưa thực hiện được thao tác. Hãy thử lại.");}return body;
 });}
 const own=(v:unknown)=>{const listing=parseOwnListing(v);if(listing.owner.id!==auth.getSnapshot().account?.id)throw new AuthError("IDENTITY_MISMATCH","Không xác nhận được đúng chủ tin.");return listing;};
 return {get:create.get,list:async(status,cursor)=>{const q=new URLSearchParams({limit:"20",...(status?{status}:{}),...(cursor?{cursor}:{})});const b=await send(`/me/listings?${q}`);if(!Array.isArray(b?.items)||!(b.nextCursor===null||typeof b.nextCursor==="string"))throw new AuthError("INVALID_RESPONSE","Danh sách tin không hợp lệ.");return{items:b.items.map(own),nextCursor:b.nextCursor};},
 update:async(id,input,key)=>{const b=await send(`/me/listings/${id}`,"PUT",input,key);own(b?.listing);return create.get(id);},
 transition:async(id,action,expectedVersion,key)=>{const b=await send(`/me/listings/${id}/transitions`,"POST",{action,expectedVersion},key);own(b?.listing);return create.get(id);},
 submission:async key=>{try{const b=await send(`/me/listing-submissions/${key}`);const s=b?.submission;if(!s||s.key!==key||!["UPDATE","TRANSITION"].includes(s.operation)||!["PROCESSING","SUCCEEDED","FAILED","EXPIRED"].includes(s.state))throw new AuthError("INVALID_RESPONSE","Kết quả đối chiếu chưa hợp lệ.");return s;}catch(e){if(e instanceof AuthError&&e.code==="NOT_FOUND")return null;throw e;}}
 };
}
