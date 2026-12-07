import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { listingAmount, type PublicListingCard as Card } from "../business/home-model";
export function PublicListingCard({item,onOpen,showType=false,showTime=false}:{item:Card;onOpen(id:string):void;showType?:boolean;showTime?:boolean}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[item.id,item.coverUrl]);
 return <Pressable accessibilityRole="button" accessibilityLabel={`Xem tin ${item.title}, ${listingAmount(item)}`} onPress={()=>onOpen(item.id)} style={styles.card}>
 {showType&&<Text style={styles.meta}>{item.type==="SELL"?"Tin bán":item.type==="BUY"?"Tìm mua":"Trao đổi"}</Text>}
 {item.coverUrl&&!failed?<Image source={{uri:item.coverUrl}} onError={()=>setFailed(true)} accessibilityLabel={item.title} style={styles.image}/>:<View style={[styles.image,styles.fallback]}><Text style={styles.fallbackText}>Chưa có ảnh</Text></View>}
 <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
 <Text numberOfLines={2} style={styles.amount}>{listingAmount(item)}</Text>
 {!!item.ownerName&&<Text numberOfLines={1} style={styles.meta}>{item.ownerName}</Text>}
 {showTime&&<Text style={styles.meta}>{relativeListingTime(item.createdAt)}</Text>}
 {!!item.areaName&&<Text numberOfLines={1} style={styles.meta}>{item.areaName}</Text>}
 </Pressable>;
}
export function relativeListingTime(value:string,now=Date.now()) { const at=Date.parse(value);if(!Number.isFinite(at))return "";const minutes=Math.max(0,Math.floor((now-at)/60000));return minutes<1?"Vừa đăng":minutes<60?`${minutes} phút trước`:minutes<1440?`${Math.floor(minutes/60)} giờ trước`:`${Math.floor(minutes/1440)} ngày trước`; }
const styles=StyleSheet.create({card:{flex:1,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E7E7E7",borderRadius:12,padding:5,gap:7},image:{width:"100%",aspectRatio:1,borderRadius:8,backgroundColor:"#ECECEC"},fallback:{alignItems:"center",justifyContent:"center"},fallbackText:{color:"#636363",fontSize:13},title:{fontSize:14,lineHeight:20,fontWeight:"500",color:"#252525",paddingHorizontal:2},amount:{fontSize:17,lineHeight:23,fontWeight:"700",color:"#D95000",paddingHorizontal:2},meta:{fontSize:12,lineHeight:17,color:"#646464",paddingHorizontal:2}});
