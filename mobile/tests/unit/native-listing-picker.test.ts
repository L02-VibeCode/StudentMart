import { afterEach, expect, it, vi } from "vitest";
import { pickListingImages } from "../../src/features/listings/data/native-listing-media";
const native=vi.hoisted(()=>({permission:vi.fn(),camera:vi.fn(),library:vi.fn(),manipulate:vi.fn()}));
vi.mock("expo-image-picker",()=>({requestCameraPermissionsAsync:native.permission,launchCameraAsync:native.camera,launchImageLibraryAsync:native.library}));
vi.mock("expo-file-system",()=>({File:class{exists=true;size=100;constructor(readonly uri:string){}}}));vi.mock("expo/fetch",()=>({fetch:vi.fn()}));
vi.mock("expo-image-manipulator",()=>({manipulateAsync:native.manipulate,SaveFormat:{JPEG:"jpeg"}}));
afterEach(()=>vi.resetAllMocks());
it("requests camera permission and never opens camera after temporary or permanent denial",async()=>{
 for(const canAskAgain of [true,false]){native.permission.mockResolvedValueOnce({granted:false,canAskAgain});await expect(pickListingImages(8,"camera")).rejects.toMatchObject({code:canAskAgain?"CAMERA_DENIED":"CAMERA_BLOCKED"});}
 expect(native.camera).not.toHaveBeenCalled();expect(native.library).not.toHaveBeenCalled();
});
it("camera cancellation preserves cancellation and capture maps bytes metadata",async()=>{
 native.permission.mockResolvedValue({granted:true});native.camera.mockResolvedValueOnce({canceled:true});expect(await pickListingImages(8,"camera")).toBeNull();
 native.manipulate.mockResolvedValue({uri:"file:///converted.jpg",width:200,height:100});
 native.camera.mockResolvedValueOnce({canceled:false,assets:[{uri:"file:///camera.jpg",fileName:"camera.jpg",mimeType:"image/jpeg",fileSize:100,width:200,height:100}]});
 const captured=await pickListingImages(8,"camera");
 expect(captured).toMatchObject([{uri:"file:///converted.jpg",mimeType:"image/jpeg",size:100,width:200,height:100}]);
 expect(captured?.[0].name).toMatch(/^listing-\d+\.jpg$/);
 expect(native.camera).toHaveBeenLastCalledWith({mediaTypes:["images"],quality:1});
});
it("library uses system selection without requesting broad photo or camera permissions",async()=>{
 native.library.mockResolvedValueOnce({canceled:true});expect(await pickListingImages(3)).toBeNull();expect(native.permission).not.toHaveBeenCalled();expect(native.camera).not.toHaveBeenCalled();
 expect(native.library).toHaveBeenCalledWith({mediaTypes:["images"],allowsMultipleSelection:true,selectionLimit:3,orderedSelection:true,quality:1});
});
