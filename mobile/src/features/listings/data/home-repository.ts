import { HomeUnavailableError, type HomeCategory, type HomeRepository } from "../business/home-model";
/** Catalog is implemented. Public feed is owned by #48 and deliberately unavailable. */
export function createHomeRepository(origin:string, request:typeof fetch=fetch):HomeRepository {
 return {
 async categories(){
  const response=await request(origin.replace(/\/$/,"")+"/api/v1/catalog/listing-categories");
  if(!response.ok)throw new Error("Catalog unavailable");
  const body:unknown=await response.json();
  if(!body||typeof body!=="object"||!("items" in body)||!Array.isArray(body.items))throw new Error("Invalid catalog");
  const seen=new Set<string>(),codes=new Set<string>();
  return body.items.map((value:unknown):HomeCategory=>{
   if(!value||typeof value!=="object")throw new Error("Invalid category");
   const v=value as Record<string,unknown>;
   if(typeof v.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.id)||typeof v.code!=="string"||!v.code.trim()||codes.has(v.code)||typeof v.name!=="string"||!v.name.trim()||seen.has(v.id))throw new Error("Invalid category");
   seen.add(v.id);codes.add(v.code);return {id:v.id,code:v.code,name:v.name};
  });
 },
 async feed(){throw new HomeUnavailableError("Public feed is not implemented");}
 };
}
