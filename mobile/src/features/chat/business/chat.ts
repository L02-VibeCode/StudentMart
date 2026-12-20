export type Message = { id: string; senderId: string; clientId: string | null; seq: number; body: string; createdAt: string };
export type MessagePreview = { senderId: string; seq: number; body: string; createdAt: string };
export type Conversation = {
  id: string;
  listing: { id: string; title: string; status?: string };
  peer: { id: string; displayName: string; schoolVerified?: boolean; schoolName?: string | null };
  lastMessage: MessagePreview | null;
  unread: number;
};
export type ConversationDetail = Conversation & { canSend: boolean };
export type ChatRepository = {
  inbox(cursor?: string): Promise<{ items: Conversation[]; nextCursor: string | null }>;
  conversation(id: string): Promise<ConversationDetail>;
  history(id: string, before?: string): Promise<{ items: Message[]; nextBefore: string | null }>;
  updates(id: string, after: number): Promise<{ items: Message[]; nextAfter: number | null }>;
  send(id: string, body: string, clientId: string): Promise<Message>;
  read(id: string, seq: number): Promise<void>;
};
