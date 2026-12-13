import { useEffect, useRef, useState } from "react";
import { AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { AuthButton, AuthLayout, styles } from "../../auth/presentation/auth-components";
import type { ChatRepository, Conversation, Message } from "../business/chat";
const errorText = (e: unknown) => e instanceof Error ? e.message : "Chưa tải được dữ liệu. Vui lòng thử lại.";

export function InboxScreen({ repository, onOpen, onBack }: { repository: ChatRepository; onOpen: (id: string) => void; onBack: () => void }) {
  const [items, setItems] = useState<Conversation[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const loading = useRef(false);
  async function load(cursor = "") {
    if (loading.current) return;
    loading.current = true; setBusy(true); setError("");
    try {
      const r = await repository.inbox(cursor);
      if (alive.current) { setItems(old => cursor ? [...old, ...r.items.filter(x => !old.some(y => y.id === x.id))] : r.items); setNext(r.nextCursor); }
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { loading.current = false; if (alive.current) setBusy(false); }
  }
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, [repository]);
  return <SafeAreaView style={styles.safe}><FlatList data={items} keyExtractor={c => c.id} contentContainerStyle={{ padding: 20, gap: 12 }}
    refreshing={busy} onRefresh={() => { void load(); }}
    ListHeaderComponent={<View style={{ gap: 12 }}><Text style={styles.title}>Tin nhắn</Text><AuthButton label="Quay lại khám phá" onPress={onBack} />{!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}</View>}
    ListEmptyComponent={!busy ? <Text style={styles.subtitle}>Chưa có hội thoại. Mở một tin đăng để liên hệ người đăng.</Text> : undefined}
    ListFooterComponent={next !== null ? <AuthButton label="Tải thêm hội thoại" loading={busy} onPress={() => { void load(next); }} /> : undefined}
    renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => onOpen(item.id)} style={styles.notice}>
      <Text style={styles.label}>{item.peer.displayName}{item.unread > 0 ? ` · ${item.unread} chưa đọc` : ""}</Text>
      <Text style={styles.hint}>{item.listing.title}</Text><Text numberOfLines={2}>{item.lastMessage?.body ?? "Chưa có tin nhắn"}</Text>
    </Pressable>} /></SafeAreaView>;
}

export function ConversationScreen({ id, accountId, repository, onBack }: { id: string; accountId: string; repository: ChatRepository; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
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
  async function load(before?: string) {
    if (fetching.current) return;
    if (before) followLatest.current = false;
    fetching.current = true; setLoading(true);
    try {
      const r = await repository.history(id, before);
      if (!alive.current) return;
      setMessages(old => { const all = [...old, ...r.items]; return [...new Map(all.map(m => [m.id, m])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)); });
      if (before || !loadedInitial.current) setNext(r.nextBefore);
      loadedInitial.current = true;
      setError("");
      if (!before && r.items.length && AppState.currentState === "active") await repository.read(id, r.items[r.items.length - 1].seq);
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { fetching.current = false; if (alive.current) setLoading(false); }
  }
  useEffect(() => {
    alive.current = true; void load();
    const timer = setInterval(() => { if (AppState.currentState === "active") void load(); }, 5000);
    return () => { alive.current = false; clearInterval(timer); };
  }, [id, repository]);
  async function send() {
    if (sendLock.current || (!text.trim() && !pending)) return;
    sendLock.current = true;
    const attempt = pending ?? { body: text.trim(), clientId: randomUUID() };
    setPending(attempt); setSending(true); setError("");
    try {
      const message = await repository.send(id, attempt.body, attempt.clientId);
      if (alive.current) { followLatest.current = true; setMessages(old => [...old.filter(m => m.id !== message.id), message]); setText(""); setPending(null); }
    } catch (e) { if (alive.current) setError(errorText(e)); }
    finally { sendLock.current = false; if (alive.current) setSending(false); }
  }
  return <SafeAreaView style={styles.safe}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={{ padding: 16, gap: 8 }}><Text style={styles.title}>Hội thoại</Text><AuthButton label="Về hộp thư" onPress={onBack} /></View>
    <FlatList ref={list} data={messages} keyExtractor={m => m.id} style={styles.flex} contentContainerStyle={{ padding: 16, gap: 10 }}
      onScroll={event => { const n = event.nativeEvent; followLatest.current = n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y < 100; }}
      scrollEventThrottle={100} onContentSizeChange={() => { if (followLatest.current) list.current?.scrollToEnd({ animated: false }); }}
      ListHeaderComponent={next ? <AuthButton label="Tin nhắn cũ hơn" loading={loading} onPress={() => { void load(next); }} /> : undefined}
      ListEmptyComponent={<Text style={styles.hint}>{loading ? "Đang tải…" : "Chưa có tin nhắn. Hãy chào người bạn muốn giao dịch."}</Text>}
      renderItem={({ item }) => <View style={{ alignSelf: item.senderId === accountId ? "flex-end" : "flex-start", maxWidth: "88%", padding: 12, borderRadius: 12, backgroundColor: item.senderId === accountId ? "#FCE4D0" : "#EFF2F5" }}>
        <Text selectable style={styles.label}>{item.body}</Text><Text style={styles.hint}>{new Date(item.createdAt).toLocaleString("vi-VN")}</Text>
      </View>} />
    <View style={{ padding: 16, gap: 10 }}>{!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!!pending && !sending && <Text style={styles.hint}>Chưa xác nhận đã gửi. Thử lại sẽ dùng cùng lần gửi để tránh trùng tin.</Text>}
      <TextInput accessibilityLabel="Nội dung tin nhắn" placeholder="Nhập tin nhắn…" value={pending?.body ?? text} onChangeText={setText}
        editable={!pending && !sending} multiline maxLength={2000} style={[styles.input, { flex: 0, maxHeight: 120, borderWidth: 1, borderColor: "#CCC", borderRadius: 10 }]} />
      <AuthButton label={pending ? "Thử gửi lại" : "Gửi"} loading={sending} disabled={!pending && !text.trim()} onPress={() => { void send(); }} />
    </View>
  </KeyboardAvoidingView></SafeAreaView>;
}
