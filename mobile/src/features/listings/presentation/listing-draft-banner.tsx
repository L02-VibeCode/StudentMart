import { useEffect, useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { AuthButton } from "../../auth/presentation/auth-components";
import type { ListingDraftBinding } from "../business/listing-draft-binding";
export function ListingDraftBanner({binding,onDiscard}:{binding:ListingDraftBinding;onDiscard?:()=>void}){
 const state=useSyncExternalStore(binding.subscribe,binding.getSnapshot);
 useEffect(()=>{void binding.open();},[binding]);
 return <View style={{gap:8}}><Text accessibilityLiveRegion="polite">{state.message}</Text>
 {state.status==="pending"&&<AuthButton disabled={binding.busy()} label="Phục hồi bản nháp" onPress={()=>{void binding.restore();}}/>}
 {state.status==="error"&&<AuthButton disabled={binding.busy()} label="Thử đọc lại bản nháp" onPress={()=>{void binding.open();}}/>}
 {["pending","error","saved"].includes(state.status)&&<AuthButton disabled={!binding.canDiscard()} label="Bỏ bản nháp" onPress={()=>{void binding.discard().then(()=>{if(binding.getSnapshot().status==="ready")onDiscard?.();});}}/>}
 {state.status==="error"&&<AuthButton disabled={binding.busy()} label="Thử lưu bản nháp" onPress={()=>{void binding.save().catch(()=>undefined);}}/>}
 </View>;
}
