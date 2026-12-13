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
  const generation = useRef(0);
  async function load(cursor = "") {
    if (loading.current) return;
    const currentGeneration = generation.current;
    loading.current = true; setBusy(true); setError("");
    try {
      const r = await repository.inbox(cursor);
      if (alive.current && generation.current === currentGeneration) { setItems(old => cursor ? [...old, ...r.items.filter(x => !old.some(y => y.id === x.id))] : r.items); setNext(r.nextCursor); }
    } catch (e) { if (alive.current && generation.current === currentGeneration) setError(errorText(e)); }
    finally { loading.current = false; if (alive.current && generation.current === currentGeneration) setBusy(false); }
  }
  useEffect(() => { alive.current = true; generation.current++; setItems([]); setNext(null); void load(); return () => { alive.current = false; generation.current++; }; }, [repository]);
  return <SafeAreaView style={styles.safe}><FlatList data={items} keyExtractor={c => c.id} contentContainerStyle={{ padding: 20, gap: 12 }}
    refreshing={busy} onRefresh={() => { void load(); }}
    ListHeaderComponent={<View style={{ gap: 12 }}><Text style={styles.title}>Tin nhắn</Text><AuthButton label="Quay lại khám phá" onPress={onBack} />{!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}</View>}
    ListEmptyComponent={!busy && !error ? <Text style={styles.subtitle}>Chưa có hội thoại. Mở một tin đăng để liên hệ người đăng.</Text> : undefined}
    ListFooterComponent={next !== null ? <AuthButton label="Tải thêm hội thoại" loading={busy} onPress={() => { void load(next); }} /> : undefined}
    renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => onOpen(item.id)} style={styles.notice}>
      <Text style={styles.label}>{item.peer.displayName}{item.unread > 0 ? ` · ${item.unread} chưa đọc` : ""}</Text>
      <Text style={styles.hint}>{item.listing.title}</Text><Text numberOfLines={2}>{item.lastMessage?.body ?? "Chưa có tin nhắn"}</Text>
    </Pressable>} /></SafeAreaView>;
}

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
