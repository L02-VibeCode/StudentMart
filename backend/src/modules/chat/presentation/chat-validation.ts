import { z } from "zod";

const MAX_SEQ = 2147483647;
export const chatUuid = z.string().uuid().transform(v => v.toLowerCase());
const limit = z.coerce.number().int().min(1).max(50).default(20);
const seqQuery = z.string().regex(/^\d{1,10}$/).transform(Number).pipe(z.number().int().min(0).max(MAX_SEQ));

export const createConversationSchema = z.strictObject({ listingId: chatUuid });
export const inboxQuerySchema = z.strictObject({ limit, cursor: z.string().min(1).max(1024).optional() });
export const messageQuerySchema = z.strictObject({ limit, before: seqQuery.optional(), after: seqQuery.optional() })
  .refine(v => v.before === undefined || v.after === undefined, { message: "Use before or after, not both", path: ["before"] });
export const sendMessageSchema = z.strictObject({
  // Postgres rejects U+0000 in text columns with 22021, so it must fail here as a 400.
  text: z.string().refine(v => !v.includes("\u0000")).trim().refine(v => Array.from(v).length >= 1 && Array.from(v).length <= 2000),
});
export const markReadSchema = z.strictObject({ seq: z.number().int().min(0).max(MAX_SEQ) });

export type InboxQuery = z.output<typeof inboxQuerySchema>;
export type MessageQuery = z.output<typeof messageQuerySchema>;
