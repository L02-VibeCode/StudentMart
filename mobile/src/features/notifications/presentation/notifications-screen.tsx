import { useEffect, useSyncExternalStore, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatNotificationTime, type AppNotification, type NotificationsModel } from "../business/notifications";
import { HomeIcon } from "../../listings/presentation/home-icon";

export function NotificationsScreen({ model, onBack, onOpenConversation }: {
  model: NotificationsModel;
  onBack(): void;
  onOpenConversation(conversationId: string): void;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  useEffect(() => { if (model.getSnapshot().status === "idle") void model.load(); }, [model]);

  async function open(item: AppNotification) {
    try {
      const confirmed = item.read ? item : await model.markRead(item.id);
      if (!confirmed.conversationId) {
        Alert.alert("Không mở được nội dung", "Thông báo không có liên kết hội thoại hợp lệ. Danh sách vẫn hiển thị theo trạng thái đã lưu.");
        return;
      }
      onOpenConversation(confirmed.conversationId);
    } catch { /* The row shows the server-safe error and retry action. */ }
  }

  return <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safe}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.back}>
        <Text style={styles.backGlyph}>‹</Text>
      </Pressable>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={styles.title}>Thông báo</Text>
        <Text style={styles.subtitle}>Cập nhật mới nhất về hoạt động của bạn</Text>
      </View>
    </View>
    {state.loadError && state.items.length > 0 && <View style={styles.refreshError}>
      <Text accessibilityRole="alert" style={styles.errorText}>{state.loadError}</Text>
      <Pressable accessibilityRole="button" onPress={() => { void model.refresh(); }} style={styles.retryButton}><Text style={styles.link}>Thử lại</Text></Pressable>
    </View>}
    <FlatList
      data={state.items}
      keyExtractor={item => item.id}
      contentContainerStyle={[styles.list, state.items.length === 0 && styles.emptyList]}
      refreshing={state.refreshing}
      onRefresh={() => { void model.refresh(); }}
      onEndReached={() => { void model.loadMore(); }}
      onEndReachedThreshold={0.35}
      ListEmptyComponent={state.status === "loading" ? <View style={styles.panel}>
        <ActivityIndicator color="#B64800" />
        <Text style={styles.panelText}>Đang tải thông báo…</Text>
      </View> : state.status === "error" ? <View style={styles.panel}>
        <Text accessibilityRole="alert" style={styles.panelTitle}>Chưa tải được thông báo</Text>
        <Text style={styles.panelText}>{state.loadError ?? "Kiểm tra kết nối rồi thử lại."}</Text>
        <Pressable accessibilityRole="button" onPress={() => { void model.load(); }} style={styles.primaryButton}><Text style={styles.primaryText}>Thử tải lại</Text></Pressable>
      </View> : <View style={styles.panel}>
        <View style={styles.emptyIcon}><HomeIcon name="bell" color="#B64800" size={28} /></View>
        <Text accessibilityRole="header" style={styles.panelTitle}>Chưa có thông báo</Text>
        <Text style={styles.panelText}>Khi có cập nhật mới, thông báo sẽ xuất hiện ở đây.</Text>
      </View>}
      renderItem={({ item }) => <NotificationRow
        item={item}
        busy={!!state.pending[item.id]}
        error={state.actionErrors[item.id] || null}
        onOpen={() => { void open(item); }}
        onRetry={() => { void open(item); }}
      />}
      ListFooterComponent={state.loadingMore ? <View style={styles.footer}><ActivityIndicator color="#B64800" /><Text style={styles.panelText}>Đang tải thêm…</Text></View>
        : state.pageError ? <View style={styles.footerError}><Text accessibilityRole="alert" style={styles.errorText}>{state.pageError}</Text><Pressable accessibilityRole="button" onPress={() => { void model.loadMore(); }} style={styles.retryButton}><Text style={styles.link}>Tải lại trang</Text></Pressable></View>
          : state.items.length > 0 && !state.nextCursor ? <Text style={styles.endText}>Bạn đã xem hết thông báo</Text> : undefined}
    />
  </SafeAreaView>;
}

function NotificationRow({ item, busy, error, onOpen, onRetry }: {
  item: AppNotification; busy: boolean; error: string | null; onOpen(): void; onRetry(): void;
}) {
  const title = item.type === "NEW_MESSAGE"
    ? `${item.actorName ?? "Có người dùng"} đã gửi tin nhắn`
    : "Bạn có thông báo mới";
  const spoken = `${title}${item.listingTitle ? `, tin đăng ${item.listingTitle}` : ""}, ${formatNotificationTime(item.createdAt)}, ${item.read ? "đã đọc" : "chưa đọc"}`;
  return <View style={[styles.card, !item.read && styles.unreadCard]}>
    <Pressable accessibilityRole="button" accessibilityLabel={spoken}
      accessibilityHint={item.read ? "Mở nội dung liên quan" : "Đánh dấu đã đọc rồi mở nội dung liên quan"}
      accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onOpen} style={styles.cardPress}>
      <View style={styles.leading}>
        {!item.read && <View accessibilityLabel="Chưa đọc" style={styles.unreadDot} />}
        <ActorAvatar name={item.actorName} uri={item.actorAvatarUrl} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.message} numberOfLines={2}>{title}</Text>
        {item.listingTitle ? <Text style={styles.listingTitle} numberOfLines={2}>Tin đăng: {item.listingTitle}</Text> : <Text style={styles.listingFallback}>Nội dung liên quan không còn sẵn có</Text>}
        <Text style={styles.time}>{formatNotificationTime(item.createdAt)}</Text>
      </View>
      {item.thumbnailUrl ? <ListingThumbnail uri={item.thumbnailUrl} /> : <View style={styles.thumbnailFallback}><HomeIcon name="chat" color="#7B4B2B" size={19} /></View>}
      {busy && <ActivityIndicator accessibilityLabel="Đang cập nhật" color="#B64800" style={styles.busy} />}
    </Pressable>
    <View style={styles.statusLine}>
      <Text style={[styles.readState, !item.read && styles.unreadState]}>{item.read ? "Đã đọc" : "Chưa đọc"}</Text>
      {error ? <View style={styles.actionError}>
        <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Thử đánh dấu đã đọc lại" disabled={busy} onPress={onRetry} style={styles.retryButton}><Text style={styles.link}>{busy ? "Đang thử…" : "Thử lại"}</Text></Pressable>
      </View> : null}
    </View>
  </View>;
}

function ActorAvatar({ name, uri }: { name: string | null; uri: string | null }) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) return <Image accessibilityElementsHidden source={{ uri }} onError={() => setFailed(true)} style={styles.avatarImage} />;
  return <View accessibilityElementsHidden style={styles.avatarFallback}>
    {name ? <Text style={styles.avatarInitial}>{Array.from(name.trim())[0]?.toLocaleUpperCase("vi-VN") ?? "?"}</Text> : <HomeIcon name="person" color="#8A4B27" size={19} />}
  </View>;
}

function ListingThumbnail({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <View style={styles.thumbnailFallback}><HomeIcon name="chat" color="#7B4B2B" size={19} /></View>
    : <Image accessibilityIgnoresInvertColors source={{ uri }} onError={() => setFailed(true)} style={styles.thumbnail} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F6F6" },
  header: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E7E7E7" },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  backGlyph: { fontSize: 34, lineHeight: 38, color: "#343434" },
  headerCopy: { flex: 1, gap: 2 },
  title: { fontSize: 20, lineHeight: 27, fontWeight: "700", color: "#252525" },
  subtitle: { fontSize: 13, lineHeight: 18, color: "#626262" },
  list: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 24, width: "100%", maxWidth: 680, alignSelf: "center", gap: 10 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  card: { backgroundColor: "#FFFFFF", borderColor: "#E5E5E5", borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, gap: 8 },
  unreadCard: { backgroundColor: "#FFF8F1", borderColor: "#F1D2B7" },
  cardPress: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10 },
  leading: { width: 38, alignItems: "center", justifyContent: "center" },
  unreadDot: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#B64800", left: -4, top: -4 },
  avatarFallback: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F5E5D8", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  avatarImage: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F5E5D8" },
  avatarInitial: { color: "#74360C", fontSize: 16, fontWeight: "700" },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  message: { fontSize: 15, lineHeight: 21, color: "#252525", fontWeight: "600" },
  listingTitle: { fontSize: 13, lineHeight: 19, color: "#505050" },
  listingFallback: { fontSize: 13, lineHeight: 19, color: "#626262" },
  time: { fontSize: 12, lineHeight: 18, color: "#626262", marginTop: 2 },
  thumbnail: { width: 48, height: 48, borderRadius: 8, backgroundColor: "#EFEFEF" },
  thumbnailFallback: { width: 48, height: 48, borderRadius: 8, backgroundColor: "#F2E8E0", alignItems: "center", justifyContent: "center" },
  busy: { position: "absolute", right: 56, bottom: 1 },
  statusLine: { minHeight: 28, borderTopWidth: 1, borderTopColor: "#ECECEC", paddingTop: 7, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  readState: { color: "#555555", fontSize: 12, lineHeight: 18 },
  unreadState: { color: "#8E3906", fontWeight: "700" },
  actionError: { flex: 1, alignItems: "flex-end", gap: 1 },
  panel: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E5E5E5", padding: 20, alignItems: "center", gap: 10 },
  panelTitle: { fontSize: 17, lineHeight: 24, fontWeight: "700", color: "#292929", textAlign: "center" },
  panelText: { color: "#626262", fontSize: 14, lineHeight: 22, textAlign: "center" },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#FFF0E2", alignItems: "center", justifyContent: "center", marginBottom: 4 },
  primaryButton: { minHeight: 44, borderRadius: 8, paddingHorizontal: 18, justifyContent: "center", alignItems: "center", backgroundColor: "#F07824", marginTop: 4 },
  primaryText: { color: "#252525", fontSize: 14, fontWeight: "700" },
  refreshError: { marginHorizontal: 14, marginTop: 10, padding: 10, borderRadius: 8, backgroundColor: "#FFF0ED", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  errorText: { color: "#9A2F27", fontSize: 13, lineHeight: 19, flexShrink: 1 },
  retryButton: { minHeight: 44, minWidth: 48, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  link: { color: "#8E3906", fontSize: 14, lineHeight: 20, fontWeight: "700" },
  footer: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  footerError: { padding: 12, backgroundColor: "#FFF0ED", borderRadius: 8, alignItems: "center", gap: 4 },
  endText: { textAlign: "center", color: "#666666", fontSize: 12, lineHeight: 18, paddingVertical: 12 },
});
