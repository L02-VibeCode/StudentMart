import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import { AuthError } from "../../auth/business/auth";
import { featureHttp } from "../../../shared/data/feature-http";
import type { ChatRepository, Conversation, ConversationDetail, Message, MessagePreview } from "../business/chat";
const uuid = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const invalid = () => new AuthError("INVALID_RESPONSE", "Không tải được dữ liệu hội thoại hợp lệ.");
export function parseMessage(value: unknown): Message {
  const m = value as { id?: unknown; senderId?: unknown; clientMessageId?: unknown; seq?: unknown; text?: unknown; createdAt?: unknown } | null;
  if (!m || !uuid(m.id) || !uuid(m.senderId) || !(m.clientMessageId === null || uuid(m.clientMessageId)) || !Number.isInteger(m.seq) || typeof m.text !== "string" || typeof m.createdAt !== "string" || !Number.isFinite(Date.parse(m.createdAt))) throw invalid();
  return { id: m.id, senderId: m.senderId, clientId: m.clientMessageId as string | null, seq: m.seq as number, body: m.text, createdAt: m.createdAt };
}
function parseMessagePreview(value: unknown): MessagePreview {
  const m = value as { senderId?: unknown; seq?: unknown; text?: unknown; createdAt?: unknown } | null;
  if (!m || !uuid(m.senderId) || !Number.isInteger(m.seq) || typeof m.text !== "string" || !m.text.length
    || typeof m.createdAt !== "string" || !Number.isFinite(Date.parse(m.createdAt))) throw invalid();
  return { senderId: m.senderId, seq: m.seq as number, body: m.text, createdAt: m.createdAt };
}
export function createChatRepository(origin: string, auth: AuthCoordinator): ChatRepository {
  const http = featureHttp(origin, auth);
  const path = (id: string) => { if (!uuid(id)) throw invalid(); return `/conversations/${id}`; };
  const parseConversation = (c: any): Conversation => {
    if (!uuid(c?.id) || !uuid(c.listing?.id) || typeof c.listing.title !== "string" || !uuid(c.counterpart?.id)
      || typeof c.counterpart.displayName !== "string" || !Number.isInteger(c.unreadCount)) throw invalid();
    const lastMessage = c.lastMessage ? parseMessagePreview(c.lastMessage) : null;
    return { id: c.id, listing: c.listing, peer: c.counterpart, lastMessage, unread: c.unreadCount };
  };
  const parseConversationDetail = (c: any): ConversationDetail => {
    if (typeof c?.canSend !== "boolean") throw invalid();
    return { ...parseConversation(c), canSend: c.canSend };
  };
  return {
    async inbox(cursor = "") {
      const r = await http.private(`/conversations?limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      if (!Array.isArray(r.items) || !(r.nextCursor === null || typeof r.nextCursor === "string")) throw invalid();
      return { items: r.items.map(parseConversation), nextCursor: r.nextCursor };
    },
    async conversation(id) {
      const r = await http.private(path(id));
      const conversation = parseConversationDetail(r.conversation);
      if (conversation.id !== id) throw invalid();
      return conversation;
    },
    async history(id, before) {
      const r = await http.private(`${path(id)}/messages?limit=50${before ? `&before=${encodeURIComponent(before)}` : ""}`);
      if (!Array.isArray(r.items) || !(r.nextCursor === null || /^\d+$/.test(String(r.nextCursor)))) throw invalid();
      return { items: r.items.map(parseMessage), nextBefore: r.nextCursor };
    },
    async updates(id, after) {
      if (!Number.isSafeInteger(after) || after < 0) throw invalid();
      const r = await http.private(`${path(id)}/messages?limit=50&after=${after}`);
      if (!Array.isArray(r.items) || !(r.nextCursor === null || /^\d+$/.test(String(r.nextCursor)))) throw invalid();
      return { items: r.items.map(parseMessage), nextAfter: r.nextCursor === null ? null : Number(r.nextCursor) };
    },
    async send(id, body, clientId) { return parseMessage((await http.private(`${path(id)}/messages`, { text: body }, { "Idempotency-Key": clientId })).message); },
    async read(id, seq) { await http.private(`${path(id)}/read`, { seq }); },
  };
}
