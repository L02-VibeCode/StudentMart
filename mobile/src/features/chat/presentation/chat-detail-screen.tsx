import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { HomeIcon } from "../../listings/presentation/home-icon";
import type { MockChatMessage, MockChatStore, MockConversation } from "../data/mock-chat-store";

export function ChatDetailScreen({
  conversationId,
  store,
  onBack,
  onOpenUserProfile,
}: {
  conversationId: string;
  store: MockChatStore;
  onBack(): void;
  onOpenUserProfile?: (conversation: MockConversation) => void;
}) {
  const conversations = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const conversation = conversations.find(c => c.id === conversationId) ?? null;
  const [draft, setDraft] = useState("");
  const listRef = useRef<FlatList<MockChatMessage>>(null);

  useEffect(() => {
    store.markRead(conversationId);
  }, [conversationId, store]);

  function handleSend() {
    if (!draft.trim()) return;
    store.sendMessage(conversationId, draft);
    setDraft("");
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  }

  if (!conversation) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>
          <Text style={styles.headerName}>Cuộc trò chuyện</Text>
        </View>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>Không tìm thấy cuộc trò chuyện này.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={onBack}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Xem hồ sơ ${conversation.peerName}`}
            onPress={() => onOpenUserProfile?.(conversation)}
            style={styles.peerTrigger}
          >
            <View style={styles.headerAvatar}>
              <HomeIcon name="person" color={colors.textSecondary} size={18} />
            </View>
            <Text numberOfLines={1} style={styles.headerName}>
              {conversation.peerName}
            </Text>
          </Pressable>
        </View>

        <View style={styles.listingCardWrap}>
          <View style={styles.listingCard}>
            {conversation.listingCoverUrl ? (
              <Image source={{ uri: conversation.listingCoverUrl }} style={styles.listingThumb} />
            ) : (
              <View style={[styles.listingThumb, styles.thumbPlaceholder]}>
                <HomeIcon name="book" color={colors.primary} size={22} />
              </View>
            )}
            <View style={styles.listingInfo}>
              <Text numberOfLines={1} style={styles.listingTitle}>
                {conversation.listingTitle}
              </Text>
              <View style={styles.listingMetaRow}>
                <Text style={styles.listingPrice}>{conversation.listingPrice}</Text>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>• {conversation.listingStatus}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={conversation.messages}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messagesList}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>
                Gửi tin nhắn đầu tiên để trao đổi với {conversation.peerName}.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMe = item.sender === "me";
            return (
              <View style={[styles.msgGroup, isMe ? styles.msgGroupMe : styles.msgGroupPeer]}>
                <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubblePeer]}>
                  <Text style={styles.bubbleText}>{item.text}</Text>
                </View>
                <Text style={[styles.msgTime, isMe && styles.msgTimeMe]}>{item.time}</Text>
              </View>
            );
          }}
        />

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Nhập tin nhắn"
            style={styles.input}
            returnKeyType="send"
            onSubmitEditing={handleSend}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            onPress={handleSend}
            disabled={!draft.trim()}
            style={({ pressed }) => [
              styles.sendBtn,
              !draft.trim() && styles.sendBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            <HomeIcon name="send" color={colors.textOnPrimary} size={18} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: { fontSize: 26, color: colors.textPrimary, lineHeight: 30, marginTop: -2 },
  peerTrigger: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  headerName: { fontSize: 17, fontWeight: "700", color: colors.textPrimary, flex: 1 },
  pressed: { opacity: 0.78 },
  listingCardWrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  listingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  listingThumb: { width: 52, height: 52, borderRadius: radius.sm, backgroundColor: "#EFEFEF" },
  thumbPlaceholder: { backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  listingInfo: { flex: 1, gap: 4 },
  listingTitle: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  listingMetaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  listingPrice: { fontSize: 16, fontWeight: "800", color: colors.primary },
  statusPill: {
    backgroundColor: colors.successBg,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillText: { color: colors.success, fontSize: 11, fontWeight: "600" },
  messagesList: { paddingHorizontal: 16, paddingVertical: 12, gap: 12, flexGrow: 1 },
  msgGroup: { maxWidth: "82%", gap: 4 },
  msgGroupPeer: { alignSelf: "flex-start" },
  msgGroupMe: { alignSelf: "flex-end" },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  bubblePeer: { backgroundColor: colors.surfaceMuted, borderTopLeftRadius: 4 },
  bubbleMe: { backgroundColor: colors.primarySoft, borderTopRightRadius: 4 },
  bubbleText: { fontSize: 14.5, lineHeight: 21, color: colors.textPrimary },
  msgTime: { fontSize: 11, color: colors.textMuted, paddingHorizontal: 4 },
  msgTimeMe: { textAlign: "right" },
  emptyWrap: { padding: 28, alignItems: "center" },
  emptyText: { fontSize: 13.5, color: colors.textSecondary, textAlign: "center" },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14.5,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { opacity: 0.45 },
});
