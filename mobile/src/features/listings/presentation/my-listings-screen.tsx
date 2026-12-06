import { useEffect,useSyncExternalStore } from "react";
import { FlatList,Image,Pressable,Text,View,ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { createMyListingsModel } from "../business/my-listings-model";
import { listingStatus } from "../business/listing-manage";
import { AuthButton } from "../../auth/presentation/auth-components";
export function MyListingsScreen({model,onOpen,onCreate,onBack}:{model:ReturnType<typeof createMyListingsModel>;onOpen(id:string):void;onCreate():void;onBack():void}){
 const state=useSyncExternalStore(model.subscribe,model.getSnapshot);useEffect(()=>{void model.load();},[model]);
 return <SafeAreaView style={{flex:1,backgroundColor:"#F5F5F5"}}><FlatList data={state.items} keyExtractor={i=>i.id} contentContainerStyle={{padding:20,gap:14,width:"100%",maxWidth:560,alignSelf:"center"}}
 ListHeaderComponent={<View style={{gap:14}}><Text accessibilityRole="header" style={{fontSize:28,fontWeight:"700"}}>Tin của tôi</Text><AuthButton label="Đăng tin mới" onPress={onCreate}/><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{[["OPEN","Đang mở"],["COMPLETED","Đã hoàn tất"],["CLOSED","Đã đóng"],["REMOVED","Đã gỡ"]].map(([s,label])=><Pressable key={s} accessibilityRole="radio" accessibilityState={{selected:s===state.status}} onPress={()=>model.filter(s)} style={{padding:14,minHeight:48,backgroundColor:s===state.status?"#FFE8CF":"white",borderRadius:16}}><Text>{label}</Text></Pressable>)}</View>{!!state.message&&<Text accessibilityLiveRegion="polite">{state.message}</Text>}<AuthButton label="Tải lại" disabled={state.busy} onPress={()=>{void model.load();}}/></View>}
 ListEmptyComponent={state.busy?<ActivityIndicator/>:state.loaded?<Text>Chưa có tin ở trạng thái này.</Text>:<Text>Chưa tải được danh sách tin.</Text>}
 renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>onOpen(item.id)} style={{backgroundColor:"white",padding:16,borderRadius:18,gap:10}}>{!!item.images[0]&&<Image source={{uri:item.images[0].url}} accessibilityLabel={`Ảnh ${item.title}`} style={{width:90,height:90,borderRadius:12}}/>}<Text style={{fontSize:18,fontWeight:"600"}}>{item.title}</Text><Text>{listingStatus(item)}</Text><Text>{item.area.name}</Text><Text>{item.type==="SELL"?`${item.price?.toLocaleString("vi-VN")} đ`:item.type==="BUY"?item.budget===null?"Chưa khai báo ngân sách":`${item.budget?.toLocaleString("vi-VN")} đ`:"Trao đổi"}</Text><Text>Xem và quản lý →</Text></Pressable>}
 ListFooterComponent={<View style={{gap:14}}>{state.nextCursor&&<AuthButton label="Tải thêm" loading={state.busy} onPress={()=>{void model.load(true);}}/>}<AuthButton label="Quay lại" onPress={onBack}/></View>}/></SafeAreaView>;
}
