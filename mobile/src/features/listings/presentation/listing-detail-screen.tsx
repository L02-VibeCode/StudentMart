import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { detailAmount, detailPostedAt, detailStatus, type ListingDetailModel, type PublicListingDetail } from "../business/listing-detail-model";

const typeName = (type: PublicListingDetail["type"]) => type === "SELL" ? "Tin bán" : type === "BUY" ? "Tìm mua" : "Trao đổi";
const conditionName = (condition: PublicListingDetail["condition"]) => condition === "USED_GOOD" ? "Đã dùng, còn tốt" : condition === "USED_FAIR" ? "Đã dùng, có hao mòn" : condition === "NEEDS_REPAIR" ? "Cần sửa chữa" : "Chưa khai báo";

export function ListingDetailScreen({ id, model, viewerId, onBack, onManage, onContact, message = "" }: {
  id: string; model: ListingDetailModel; viewerId: string | null; onBack(): void;
  onManage(id: string): void; onContact(id: string): void; message?: string;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const lease = useRef(0), currentViewer = useRef(viewerId);
  currentViewer.current = viewerId;
  useEffect(() => { lease.current++; void model.load(id); return () => { lease.current++; model.reset(); }; }, [id, model]);
  const listing = state.id === id && state.status === "ready" ? state.listing : null;
  const owner = !!listing && !!viewerId && listing.owner.id === viewerId;
  async function contact() {
    if (!listing || listing.lifecycle.status !== "OPEN") return;
    const currentLease = lease.current, actor = viewerId;
    // Read again before entering auth/contact intent. The navigation/server boundary
    // still owns current membership, block/restriction and conversation permission.
    if (await model.recheck(id) && currentLease === lease.current && actor === currentViewer.current) onContact(id);
  }
  return <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable>
      <Text accessibilityRole="header" style={styles.headerTitle}>Chi tiết sản phẩm</Text>
    </View>
    <ScrollView style={styles.flex} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={state.id === id && state.status === "loading"} onRefresh={() => { void model.load(id); }} tintColor="#EC6D1F" />}>
      {listing ? <>
        <ListingGallery key={listing.id} images={listing.images} title={listing.title} />
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>{listing.title}</Text>
          <View style={[styles.status, listing.lifecycle.status === "OPEN" && styles.statusOpen]}><Text style={[styles.statusText, listing.lifecycle.status === "OPEN" && styles.statusOpenText]}>{detailStatus(listing)}</Text></View>
        </View>
        <Text style={styles.amount}>{detailAmount(listing)}</Text>
        <View style={styles.metadata}><Text style={styles.type}>{typeName(listing.type)}</Text><Text style={styles.metaText}>{listing.category.name}</Text><Text style={styles.metaText}>• {listing.area.name}</Text></View>
        <Text style={styles.metaText}>{detailPostedAt(listing.createdAt)}</Text>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{listing.type === "BUY" ? "Mô tả nhu cầu" : "Mô tả sản phẩm"}</Text>
        <Text style={styles.description}>{listing.description}</Text>
        {listing.type !== "BUY" && <Text style={styles.description}>Tình trạng: {conditionName(listing.condition)}</Text>}
        {listing.type === "EXCHANGE" && <View style={styles.section}><Text style={styles.sectionTitle}>Mong muốn trao đổi</Text><Text style={styles.description}>{listing.exchangeWanted || "Chưa có thông tin bổ sung."}</Text></View>}
        <View style={styles.ownerPanel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Người đăng</Text>
          <Text style={styles.ownerName}>{listing.owner.displayName}</Text>
          <Pressable accessibilityRole="button" style={styles.profileButton} onPress={() => Alert.alert("Hồ sơ công khai chưa sẵn sàng", "Hồ sơ công khai của người đăng sẽ được bổ sung trong phiên bản sau. Thông tin hồ sơ riêng không được dùng thay cho hồ sơ công khai.")}><Text style={styles.link}>Xem hồ sơ người đăng</Text></Pressable>
        </View>
        {listing.lifecycle.status !== "OPEN" && <Text accessibilityLiveRegion="polite" style={styles.notice}>Tin không còn mở để bắt đầu liên hệ mới. Hội thoại đã có áp dụng quyền hiện tại của hệ thống.</Text>}
      </> : <View style={styles.panel}>
        {state.status === "idle" || state.status === "loading" || state.id !== id ? <><ActivityIndicator color="#EC6D1F" /><Text style={styles.description}>Đang tải chi tiết tin…</Text></> : <>
          <Text accessibilityLiveRegion="polite" style={styles.panelTitle}>{state.message}</Text>
          <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { void model.load(id); }}><Text style={styles.link}>Thử tải lại</Text></Pressable>
        </>}
      </View>}
      {!!message && <Text accessibilityRole="alert" style={styles.notice}>{message}</Text>}
    </ScrollView>
    <View style={styles.footer}>
      <Pressable accessibilityRole="button" disabled={!listing || (!owner && listing.lifecycle.status !== "OPEN")}
        style={[styles.contact, (!listing || (!owner && listing.lifecycle.status !== "OPEN")) && styles.disabled]}
        onPress={() => { if (owner) onManage(id); else void contact(); }}>
        <Text style={styles.contactText}>{owner ? "Quản lý tin của tôi" : listing && listing.lifecycle.status !== "OPEN" ? detailStatus(listing) : "Nhắn tin với người đăng"}</Text>
      </Pressable>
    </View>
  </SafeAreaView>;
}

function ListingGallery({ images, title }: { images: PublicListingDetail["images"]; title: string }) {
  const dimensions = useWindowDimensions();
  const [width, setWidth] = useState(Math.min(dimensions.width, 640) - 32);
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const imageKey = images.map(image => image.id + image.url).join("|");
  useEffect(() => { setPage(0); setFailed({}); }, [imageKey, width]);
  return <View onLayout={event => { const next = event.nativeEvent.layout.width; if (next > 0) setWidth(next); }} style={styles.gallery}>
    {images.length ? <ScrollView key={imageKey + width} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={event => setPage(Math.max(0, Math.min(images.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))}>
      {images.map((image, index) => <View key={image.id} style={[styles.slide, { width }]}>
        {failed[image.id] ? <View style={styles.imageFallback}><Text style={styles.fallbackText}>Chưa tải được ảnh</Text></View> : <Image source={{ uri: image.url }} resizeMode="cover" accessibilityLabel={`${title}, ảnh ${index + 1} trên ${images.length}`} style={styles.image} onError={() => setFailed(previous => ({ ...previous, [image.id]: true }))} />}
      </View>)}
    </ScrollView> : <View style={styles.imageFallback}><Text style={styles.fallbackText}>Tin chưa có ảnh</Text></View>}
    {images.length > 1 && <View style={styles.page}><Text accessibilityLabel={`Ảnh ${page + 1} trên ${images.length}`} style={styles.pageText}>{page + 1} / {images.length}</Text></View>}
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F6F6" }, flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 44, height: 44, borderRadius: 24, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E9E9E9", alignItems: "center", justifyContent: "center" }, backText: { fontSize: 30, color: "#282828", lineHeight: 34 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#282828", flexShrink: 1 },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", padding: 16, paddingTop: 8, gap: 12, paddingBottom: 28 },
  gallery: { width: "100%", aspectRatio: 1.06, borderRadius: 12, overflow: "hidden", backgroundColor: "#EAEAEA" }, slide: { height: "100%" }, image: { width: "100%", height: "100%" },
  imageFallback: { flex: 1, width: "100%", height: "100%", alignItems: "center", justifyContent: "center", backgroundColor: "#EAEAEA" }, fallbackText: { color: "#626262", fontSize: 15 },
  page: { position: "absolute", bottom: 10, right: 10, backgroundColor: "#333333CC", borderRadius: 12, paddingVertical: 3, paddingHorizontal: 9 }, pageText: { color: "#FFFFFF", fontSize: 12 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginTop: 8 }, title: { fontSize: 24, lineHeight: 32, fontWeight: "700", color: "#282828", flexGrow: 1, flexBasis: "65%" },
  status: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: "#EAEAEA" }, statusOpen: { backgroundColor: "#E8F4ED" }, statusText: { fontSize: 12, lineHeight: 18, fontWeight: "600", color: "#575757" }, statusOpenText: { color: "#167143" },
  amount: { fontSize: 20, lineHeight: 28, fontWeight: "700", color: "#D95000" }, metadata: { flexDirection: "row", gap: 8, flexWrap: "wrap", alignItems: "center" }, type: { backgroundColor: "#FFF0DE", borderRadius: 5, paddingHorizontal: 8, paddingVertical: 4, color: "#A94200", fontSize: 12 }, metaText: { fontSize: 12, lineHeight: 18, color: "#626262" },
  sectionTitle: { marginTop: 8, fontSize: 19, lineHeight: 26, fontWeight: "700", color: "#282828" }, description: { fontSize: 15, lineHeight: 23, color: "#414141" }, section: { gap: 6 },
  ownerPanel: { borderTopWidth: 1, borderColor: "#E5E5E5", marginTop: 8, paddingTop: 12, gap: 6 }, ownerName: { fontSize: 16, color: "#282828", fontWeight: "600" }, profileButton: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }, link: { color: "#B64800", fontSize: 15, fontWeight: "600" },
  panel: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 20, gap: 14 }, panelTitle: { fontSize: 17, lineHeight: 25, color: "#343434", fontWeight: "600" }, retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }, notice: { fontSize: 14, lineHeight: 22, color: "#626262" },
  footer: { backgroundColor: "#FFFFFF", paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: "#EEEEEE" }, contact: { minHeight: 48, borderRadius: 8, backgroundColor: "#B64800", alignItems: "center", justifyContent: "center", padding: 12 }, contactText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700", textAlign: "center" }, disabled: { opacity: 0.5 },
});
