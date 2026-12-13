export type Message = { id: string; senderId: string; clientId: string | null; seq: number; body: string; createdAt: string };
export type Conversation = { id: string; listing: { id: string; title: string }; peer: { id: string; displayName: string }; lastMessage: Message | null; unread: number };
export type ChatRepository = {
  inbox(cursor?: string): Promise<{ items: Conversation[]; nextCursor: string | null }>;
  history(id: string, before?: string): Promise<{ items: Message[]; nextBefore: string | null }>;
  send(id: string, body: string, clientId: string): Promise<Message>;
  read(id: string, seq: number): Promise<void>;
};
