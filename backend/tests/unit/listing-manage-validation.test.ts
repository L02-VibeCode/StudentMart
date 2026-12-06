import { expect, it } from "vitest";
import { updateListingSchema, transitionListingSchema, ownListingQuerySchema } from "../../src/modules/listings/presentation/listing-validation";
const input={type:"BUY",title:"A valid listing title",description:"Needed for study",categoryId:"10000000-0000-4000-8000-000000000001",areaId:"20000000-0000-4000-8000-000000000001",budget:null,mediaIds:[],expectedVersion:1};
it("edit requires an explicit positive integer version without accepting owner or lifecycle writes",()=>{
 expect(updateListingSchema.safeParse(input).success).toBe(true);
 for(const expectedVersion of [undefined,0,-1,1.2,"1"])expect(updateListingSchema.safeParse({...input,expectedVersion}).success).toBe(false);
 for(const field of ["ownerId","role","lifecycle","status","removalActor"])expect(updateListingSchema.safeParse({...input,[field]:"ADMIN"}).success).toBe(false);
});
it("transitions only accept reviewed actions and a version, not arbitrary reopening or completion claims",()=>{
 for(const action of ["COMPLETE","CLOSE","REMOVE"])expect(transitionListingSchema.safeParse({action,expectedVersion:1}).success).toBe(true);
 for(const action of ["REOPEN","OPEN","SOLD"])expect(transitionListingSchema.safeParse({action,expectedVersion:1}).success).toBe(false);
 expect(transitionListingSchema.safeParse({action:"COMPLETE",expectedVersion:1,completion:"SOLD"}).success).toBe(false);
});
it("owner page queries reject widening identities and malformed pagination",()=>{
 expect(ownListingQuerySchema.parse({})).toEqual({limit:20});
 expect(ownListingQuerySchema.parse({limit:"50",status:"REMOVED"})).toEqual({limit:50,status:"REMOVED"});
 for(const query of [{limit:"0"},{limit:"51"},{limit:"1.5"},{cursor:"x".repeat(1025)},{accountId:input.areaId},{status:"ALL"}])expect(ownListingQuerySchema.safeParse(query).success).toBe(false);
});
