import { useState, useSyncExternalStore } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { MockChatStore, MockConversation } from "../data/mock-chat-store";

export function ChatInboxScreen({
  store,
  onOpenConversation,
  onHome,
  onCategories,
  onCreate,
  onProfile,
}: {
  store: MockChatStore;
  onOpenConversation(id: string): void;
  onHome(): void;
  onCategories(): void;
  onCreate(): void;
  onProfile(): void;
}) {
  const conversations = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [query, setQuery] = useState("");
  const unreadTotal = store.getUnreadTotal();

  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? conversations.filter(
        c =>
          c.peerName.toLowerCase().includes(normalized) ||
          c.listingTitle.toLowerCase().includes(normalized) ||
          c.lastMessage.toLowerCase().includes(normalized),
      )
    : conversations;

  const renderItem = ({ item }: { item: MockConversation }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Trò chuyện với ${item.peerName} về ${item.listingTitle}`}
      onPress={() => {
        store.markRead(item.id);
        onOpenConversation(item.id);
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.avatar, item.avatarAccent ? styles.avatarOrange : styles.avatarGray]}>
        <Text style={[styles.initials, item.avatarAccent && styles.initialsOrange]}>
          {item.peerInitials}
        </Text>
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text numberOfLines={1} style={[styles.peerName, item.unread > 0 && styles.peerNameUnread]}>
            {item.peerName}
          </Text>
          {item.unread > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{item.unread}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.rowMid}>
          <Text numberOfLines={1} style={styles.listingTitle}>
            {item.listingTitle}
          </Text>
          <Text style={styles.time}>{item.lastTime}</Text>
        </View>
        <Text
          numberOfLines={2}
          style={[styles.lastMessage, item.unread > 0 && styles.lastMessageUnread]}
        >
          {item.lastMessage}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Tin nhắn
        </Text>
        <View style={styles.search}>
          <HomeIcon name="search" color={colors.textMuted} size={17} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm kiếm cuộc trò chuyện..."
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Tìm kiếm cuộc trò chuyện"
            style={styles.searchInput}
          />
          {!!query && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xóa tìm kiếm"
              onPress={() => setQuery("")}
              style={styles.clearBtn}
            >
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Không tìm thấy cuộc trò chuyện</Text>
            <Text style={styles.emptySub}>Thử tìm theo tên người dùng hoặc tên sản phẩm khác.</Text>
          </View>
        }
      />

      <BottomNavigation
        active="chat"
        onHome={onHome}
        onCategories={onCategories}
        onCreate={onCreate}
        onChat={() => {}}
        onProfile={onProfile}
        unreadChatCount={unreadTotal}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 12,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.textPrimary },
  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.textPrimary, paddingVertical: 8 },
  clearBtn: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 20, color: colors.textMuted },
  listContent: { flexGrow: 1, paddingBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: "#FAFAFA" },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarOrange: { backgroundColor: colors.primary },
  avatarGray: { backgroundColor: "#E5E5E5" },
  initials: { fontSize: 13.5, fontWeight: "700", color: "#555555" },
  initialsOrange: { color: colors.textOnPrimary },
  rowBody: { flex: 1, gap: 3 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  peerName: { fontSize: 15.5, fontWeight: "600", color: colors.textPrimary, flex: 1 },
  peerNameUnread: { fontWeight: "700" },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  unreadBadgeText: { color: colors.textOnPrimary, fontSize: 11, fontWeight: "700" },
  rowMid: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  listingTitle: { fontSize: 12.5, color: colors.textMuted, flex: 1 },
  time: { fontSize: 12, color: colors.textMuted },
  lastMessage: { fontSize: 13.5, color: colors.textSecondary, lineHeight: 19 },
  lastMessageUnread: { color: colors.textPrimary, fontWeight: "500" },
  divider: { height: 1, backgroundColor: colors.divider, marginLeft: 76 },
  empty: { padding: 32, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.textPrimary },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
});
