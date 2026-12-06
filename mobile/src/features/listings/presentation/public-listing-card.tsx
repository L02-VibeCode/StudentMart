import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { listingAmount, type PublicListingCard as Card } from "../business/home-model";
export function PublicListingCard({item,onOpen}:{item:Card;onOpen(id:string):void}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[item.id,item.coverUrl]);
 return <Pressable accessibilityRole="button" accessibilityLabel={`Xem tin ${item.title}, ${listingAmount(item)}`} onPress={()=>onOpen(item.id)} style={styles.card}>
 {item.coverUrl&&!failed?<Image source={{uri:item.coverUrl}} onError={()=>setFailed(true)} accessibilityLabel={item.title} style={styles.image}/>:<View style={[styles.image,styles.fallback]}><Text style={styles.fallbackText}>Chưa có ảnh</Text></View>}
 <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
 <Text numberOfLines={2} style={styles.amount}>{listingAmount(item)}</Text>
 {!!item.ownerName&&<Text numberOfLines={1} style={styles.meta}>{item.ownerName}</Text>}
 {!!item.areaName&&<Text numberOfLines={1} style={styles.meta}>{item.areaName}</Text>}
 </Pressable>;
}
const styles=StyleSheet.create({card:{flex:1,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E7E7E7",borderRadius:12,padding:5,gap:7},image:{width:"100%",aspectRatio:1,borderRadius:8,backgroundColor:"#ECECEC"},fallback:{alignItems:"center",justifyContent:"center"},fallbackText:{color:"#636363",fontSize:13},title:{fontSize:14,lineHeight:20,fontWeight:"500",color:"#252525",paddingHorizontal:2},amount:{fontSize:17,lineHeight:23,fontWeight:"700",color:"#D95000",paddingHorizontal:2},meta:{fontSize:12,lineHeight:17,color:"#646464",paddingHorizontal:2}});
