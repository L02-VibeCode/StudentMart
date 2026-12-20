import { useEffect, useRef, useState } from "react";
import { AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { colors, radius } from "../../../shared/presentation/theme/design-tokens";
import { AuthButton, styles } from "../../auth/presentation/auth-components";
import { BottomNavigation } from "../../listings/presentation/bottom-navigation";
import type { ChatRepository, Conversation, Message } from "../business/chat";
const errorText = (e: unknown) => e instanceof Error ? e.message : "Chưa tải được dữ liệu. Vui lòng thử lại.";

function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "SM";
}

function formatInboxTime(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function InboxScreen({
  repository,
  onOpen,
  onBack,
  onHome,
  onCategories,
  onCreate,
  onProfile,
  unreadChatCount = 0,
}: {
  repository: ChatRepository;
  onOpen: (id: string) => void;
  onBack: () => void;
  onHome?: () => void;
  onCategories?: () => void;
  onCreate?: () => void;
  onProfile?: () => void;
  unreadChatCount?: number;
}) {
  const [items, setItems] = useState<Conversation[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const loading = useRef(false);
  const generation = useRef(0);
  async function load(cursor = "", silent = false) {
    if (loading.current) return;
    const currentGeneration = generation.current;
    loading.current = true;
    if (!silent) {
      setBusy(true);
      setError("");
    }
    try {
      const r = await repository.inbox(cursor);
      if (alive.current && generation.current === currentGeneration) {
        setItems(old => cursor ? [...old, ...r.items.filter(x => !old.some(y => y.id === x.id))] : r.items);
        setNext(r.nextCursor);
      }
    } catch (e) {
      if (alive.current && generation.current === currentGeneration && !silent) setError(errorText(e));
    } finally {
      loading.current = false;
      if (alive.current && generation.current === currentGeneration && !silent) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    generation.current++;
    setItems([]);
    setNext(null);
    void load();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void load("", true);
    }, 8000);
    return () => {
      alive.current = false;
      generation.current++;
      clearInterval(timer);
    };
  }, [repository]);

  const totalUnread = Math.max(unreadChatCount, items.reduce((sum, item) => sum + item.unread, 0));

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={inboxStyles.safe}>
      <View style={inboxStyles.header}>
        <Text accessibilityRole="header" style={inboxStyles.headerTitle}>
          Tin nhắn
        </Text>
      </View>
      <FlatList
        data={items}
        keyExtractor={c => c.id}
        contentContainerStyle={inboxStyles.list}
        refreshing={busy}
        onRefresh={() => { void load(); }}
        ListHeaderComponent={
          error ? (
            <View style={inboxStyles.errorWrap}>
              <Text style={styles.error} accessibilityRole="alert">{error}</Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          !busy && !error ? (
            <View style={inboxStyles.empty}>
              <Text style={inboxStyles.emptyTitle}>Chưa có tin nhắn</Text>
              <Text style={inboxStyles.emptyText}>
                Mở một tin đăng bất kỳ rồi bấm Nhắn tin để bắt đầu trò chuyện.
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          next !== null ? (
            <View style={inboxStyles.footer}>
              <AuthButton label="Tải thêm hội thoại" loading={busy} onPress={() => { void load(next); }} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const unread = item.unread > 0;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => [inboxStyles.row, pressed && inboxStyles.pressed]}
            >
              <View style={[inboxStyles.avatar, unread && inboxStyles.avatarUnread]}>
                <Text style={[inboxStyles.avatarText, unread && inboxStyles.avatarTextUnread]}>
                  {initialsOf(item.peer.displayName)}
                </Text>
              </View>
              <View style={inboxStyles.body}>
                <View style={inboxStyles.topRow}>
                  <Text numberOfLines={1} style={[inboxStyles.name, unread && inboxStyles.nameUnread]}>
                    {item.peer.displayName}
                  </Text>
                  <Text style={inboxStyles.time}>{formatInboxTime(item.lastMessage?.createdAt)}</Text>
                </View>
                <Text numberOfLines={1} style={inboxStyles.listing}>
                  {item.listing.title}
                </Text>
                <View style={inboxStyles.bottomRow}>
                  <Text numberOfLines={1} style={[inboxStyles.preview, unread && inboxStyles.previewUnread]}>
                    {item.lastMessage?.body ?? "Chưa có tin nhắn"}
                  </Text>
                  {unread && (
                    <View style={inboxStyles.badge}>
                      <Text style={inboxStyles.badgeText}>{item.unread > 99 ? "99+" : item.unread}</Text>
                    </View>
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
      <BottomNavigation
        active="chat"
        onHome={onHome ?? onBack}
        onCategories={onCategories ?? onBack}
        onCreate={onCreate ?? onBack}
        onChat={() => { void load(); }}
        onProfile={onProfile ?? onBack}
        unreadChatCount={totalUnread}
      />
    </SafeAreaView>
  );
}

const inboxStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerTitle: { fontSize: 22, fontWeight: "700", color: colors.textPrimary },
  list: { flexGrow: 1 },
  errorWrap: { padding: 16 },
  empty: { padding: 32, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  emptyText: { fontSize: 13.5, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  footer: { padding: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  pressed: { opacity: 0.78 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarUnread: { backgroundColor: colors.primary },
  avatarText: { fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  avatarTextUnread: { color: colors.textOnPrimary },
  body: { flex: 1, gap: 2 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.textPrimary },
  nameUnread: { fontWeight: "700" },
  time: { fontSize: 12, color: colors.textMuted },
  listing: { fontSize: 12.5, color: colors.textSecondary },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2 },
  preview: { flex: 1, fontSize: 13.5, color: colors.textSecondary },
  previewUnread: { color: colors.textPrimary, fontWeight: "600" },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { color: colors.textOnPrimary, fontSize: 11, fontWeight: "700" },
});

export function ConversationScreen({ id, accountId, repository, onBack }: { id: string; accountId: string; repository: ChatRepository; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [detail, setDetail] = useState<{ peer: string; listing: string; canSend: boolean } | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<{ body: string; clientId: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const alive = useRef(true);
  const fetching = useRef(false);
  const sendLock = useRef(false);
  const loadedInitial = useRef(false);
  const list = useRef<FlatList<Message>>(null);
  const followLatest = useRef(true);
  const generation = useRef(0);
  const lastSeq = useRef(0);
  async function load(before?: string) {
    if (fetching.current) return;
    if (before) followLatest.current = false;
    fetching.current = true; setLoading(true);
    const currentGeneration = generation.current;
    try {
      const current = generation.current;
      const r = await repository.history(id, before);
      if (!alive.current || generation.current !== current) return;
      setMessages(old => { const all = [...old, ...r.items]; return [...new Map(all.map(m => [m.id, m])).values()].sort((a, b) => a.seq - b.seq); });
      lastSeq.current = Math.max(lastSeq.current, ...r.items.map(message => message.seq), 0);
      if (before || !loadedInitial.current) setNext(r.nextBefore);
      loadedInitial.current = true;
      setError("");
      if (!before && r.items.length && AppState.currentState === "active") await repository.read(id, r.items[r.items.length - 1].seq);
    } catch (e) { if (alive.current && generation.current === currentGeneration) setError(errorText(e)); }
    finally { fetching.current = false; if (alive.current && generation.current === currentGeneration) setLoading(false); }
  }
  async function poll() {
    if (fetching.current || !loadedInitial.current || AppState.currentState !== "active") return;
    fetching.current = true;
    const currentGeneration = generation.current;
    let after = lastSeq.current;
    let lastNewSeq = 0;
    try {
      while (alive.current && generation.current === currentGeneration) {
        const requestedAfter = after;
        const page = await repository.updates(id, requestedAfter);
        if (!alive.current || generation.current !== currentGeneration) return;
        if (page.items.length) {
          lastNewSeq = page.items[page.items.length - 1].seq;
          after = lastNewSeq;
          lastSeq.current = Math.max(lastSeq.current, lastNewSeq);
          setMessages(old => [...new Map([...old, ...page.items].map(message => [message.id, message])).values()].sort((a, b) => a.seq - b.seq));
        }
        if (page.nextAfter === null || page.nextAfter <= requestedAfter) break;
        after = page.nextAfter;
      }
      if (lastNewSeq && AppState.currentState === "active") await repository.read(id, lastNewSeq);
    } catch (e) { if (alive.current && generation.current === currentGeneration) setError(errorText(e)); }
    finally { fetching.current = false; }
  }
  async function retryConversation() {
    const currentGeneration = generation.current;
    setError("");
    void repository.conversation(id).then(c => {
      if (alive.current && generation.current === currentGeneration) setDetail({ peer: c.peer.displayName, listing: c.listing.title, canSend: c.canSend });
    }).catch(e => { if (alive.current && generation.current === currentGeneration) setError(errorText(e)); });
    await load();
  }
  useEffect(() => {
    alive.current = true;
    generation.current++;
    const currentGeneration = generation.current;
    loadedInitial.current = false; lastSeq.current = 0; setMessages([]); setNext(null); setDetail(null); setError("");
    void repository.conversation(id).then(c => {
      if (alive.current && generation.current === currentGeneration) setDetail({ peer: c.peer.displayName, listing: c.listing.title, canSend: c.canSend });
    }).catch(e => { if (alive.current && generation.current === currentGeneration) setError(errorText(e)); });
    void load();
    const timer = setInterval(() => { void poll(); }, 5000);
    return () => { alive.current = false; clearInterval(timer); };
  }, [id, repository]);
  async function send() {
    if (sendLock.current || (!text.trim() && !pending)) return;
    sendLock.current = true;
    const attempt = pending ?? { body: text.trim(), clientId: randomUUID() };
    setPending(attempt); setSending(true); setError("");
    try {
      const message = await repository.send(id, attempt.body, attempt.clientId);
      if (alive.current) { followLatest.current = true; lastSeq.current = Math.max(lastSeq.current, message.seq); setMessages(old => [...old.filter(m => m.id !== message.id), message].sort((a, b) => a.seq - b.seq)); setText(""); setPending(null); }
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { sendLock.current = false; if (alive.current) setSending(false); }
  }
  return <SafeAreaView style={styles.safe}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={{ padding: 16, gap: 8 }}><Text style={styles.title}>{detail?.peer ?? "Đang tải hội thoại…"}</Text>{detail && <Text style={styles.hint}>{detail.listing}</Text>}{!!error && !pending && <AuthButton label="Tải lại hội thoại" onPress={() => { void retryConversation(); }} />}<AuthButton label="Về hộp thư" onPress={onBack} /></View>
    <FlatList ref={list} data={messages} keyExtractor={m => m.id} style={styles.flex} contentContainerStyle={{ padding: 16, gap: 10 }}
      onScroll={event => { const n = event.nativeEvent; followLatest.current = n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y < 100; }}
      scrollEventThrottle={100} onContentSizeChange={() => { if (followLatest.current) list.current?.scrollToEnd({ animated: false }); }}
      ListHeaderComponent={next ? <AuthButton label="Tin nhắn cũ hơn" loading={loading} onPress={() => { void load(next); }} /> : undefined}
      ListEmptyComponent={<Text style={styles.hint}>{loading ? "Đang tải…" : "Chưa có tin nhắn. Hãy chào người bạn muốn giao dịch."}</Text>}
      renderItem={({ item }) => <View style={{ alignSelf: item.senderId === accountId ? "flex-end" : "flex-start", maxWidth: "88%", padding: 12, borderRadius: 12, backgroundColor: item.senderId === accountId ? "#FCE4D0" : "#EFF2F5" }}>
        <Text selectable style={styles.label}>{item.body}</Text><Text style={styles.hint}>{new Date(item.createdAt).toLocaleString("vi-VN")}</Text>
      </View>} />
    <View style={{ padding: 16, gap: 10 }}>{!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!!detail && !detail.canSend && <Text style={styles.hint}>Hiện tại bạn chưa thể gửi thêm tin nhắn trong hội thoại này.</Text>}
      {!!pending && !sending && <Text style={styles.hint}>Chưa xác nhận đã gửi. Thử lại sẽ dùng cùng lần gửi để tránh trùng tin.</Text>}
      <TextInput accessibilityLabel="Nội dung tin nhắn" placeholder="Nhập tin nhắn…" value={pending?.body ?? text} onChangeText={setText}
        editable={!pending && !sending && detail?.canSend === true} multiline maxLength={2000} style={[styles.input, { flex: 0, maxHeight: 120, borderWidth: 1, borderColor: "#CCC", borderRadius: 10 }]} />
      <AuthButton label={pending ? "Thử gửi lại" : "Gửi"} loading={sending} disabled={!pending && (detail?.canSend !== true || !text.trim())} onPress={() => { void send(); }} />
    </View>
  </KeyboardAvoidingView></SafeAreaView>;
}
