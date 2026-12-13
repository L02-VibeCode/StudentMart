import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { createContext, useContext } from "react";
import { HomeIcon, type HomeIconName } from "./home-icon";
export const InboxNavigationContext = createContext<(() => void) | null>(null);
export function BottomNavigation({ active = "home", onHome, onCategories, onCreate, onProfile }: { active?: "home" | "categories" | "profile"; onHome(): void; onCategories(): void; onCreate(): void; onProfile(): void }) {
  const openInbox = useContext(InboxNavigationContext);
  return <View style={styles.bar} accessibilityRole="tablist">
    <Item label="Trang chủ" icon="home" active={active === "home"} onPress={onHome} />
    <Item label="Danh mục" icon="grid" active={active === "categories"} onPress={onCategories} />
    <Item label="Đăng tin" icon="plus" featured onPress={onCreate} />
    <Item label="Tin nhắn" icon="chat" onPress={openInbox ?? (() => Alert.alert("Tin nhắn chưa sẵn sàng", "Hộp thư sẽ được bổ sung khi chức năng hội thoại sẵn sàng."))} />
    <Item label="Cá nhân" icon="person" active={active === "profile"} onPress={onProfile} />
  </View>;
}
function Item({ label, icon, active = false, featured = false, onPress }: { label: string; icon: HomeIconName; active?: boolean; featured?: boolean; onPress(): void }) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={styles.item}><View style={featured ? styles.plus : undefined}><HomeIcon name={icon} color={featured ? "#FFFFFF" : active ? "#ED6C20" : "#747474"} size={22} /></View><Text style={[styles.label, (active || featured) && styles.active]}>{label}</Text></Pressable>;
}
const styles = StyleSheet.create({ bar: { backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E4E4E4", flexDirection: "row", paddingTop: 4 }, item: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 7, paddingHorizontal: 1 }, label: { fontSize: 10, lineHeight: 15, color: "#646464", textAlign: "center" }, active: { color: "#B64800", fontWeight: "600" }, plus: { backgroundColor: "#F47721", borderRadius: 8, padding: 3 } });
