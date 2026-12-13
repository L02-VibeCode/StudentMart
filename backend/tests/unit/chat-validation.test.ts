import { expect, it } from "vitest";
import { chatUuid, createConversationSchema, inboxQuerySchema, markReadSchema, messageQuerySchema, sendMessageSchema } from "../../src/modules/chat/presentation/chat-validation";

const id = "10000000-0000-4000-8000-00000000000A";

it("normalizes valid chat input and applies documented defaults", () => {
  expect(createConversationSchema.parse({ listingId: id })).toEqual({ listingId: id.toLowerCase() });
  expect(sendMessageSchema.parse({ text: "  xin chào  " })).toEqual({ text: "xin chào" });
  expect(sendMessageSchema.parse({ text: "\u{1f600}".repeat(2000) }).text).toHaveLength(4000);
  expect(messageQuerySchema.parse({})).toEqual({ limit: 20 });
  expect(messageQuerySchema.parse({ before: "16", limit: "10" })).toEqual({ before: 16, limit: 10 });
  expect(messageQuerySchema.parse({ after: "0" })).toEqual({ after: 0, limit: 20 });
  expect(inboxQuerySchema.parse({ limit: "50" })).toEqual({ limit: 50 });
  expect(markReadSchema.parse({ seq: 0 })).toEqual({ seq: 0 });
  expect(chatUuid.parse(id)).toBe(id.toLowerCase());
});

it("rejects malformed listing ids and extra fields on create", () => {
  for (const body of [{}, { listingId: "not-a-uuid" }, { listingId: 1 }, { listingId: id, ownerId: id }, { listingId: id, initiatorId: id }]) {
    expect(createConversationSchema.safeParse(body).success).toBe(false);
  }
});

it("rejects empty, blank, too long or non-text messages and injected sender fields", () => {
  for (const body of [{}, { text: "" }, { text: "   \n\t " }, { text: "x".repeat(2001) }, { text: 5 }, { text: "hi", senderId: id }, { text: "hi", seq: 1 }]) {
    expect(sendMessageSchema.safeParse(body).success).toBe(false);
  }
  expect(sendMessageSchema.safeParse({ text: "x".repeat(2000) }).success).toBe(true);
});

// Same boundary set as tests/contracts/chat-contract.test.cjs so Zod and the OpenAPI pattern agree.
const acceptedText = [" " + "x".repeat(2000) + " ", "\u{1f600}".repeat(2000), "dòng 1\ndòng 2\n\n  dòng 3", "\t a \n"];
const rejectedText = ["", "   \n\t ", "x".repeat(2001), "\u{1f600}".repeat(2001), "\u0000", "a\u0000b", " \u0000 "];

it("applies the shared text boundaries after trimming and rejects NUL anywhere", () => {
  for (const text of acceptedText) expect(sendMessageSchema.safeParse({ text }).success, JSON.stringify(text.slice(0, 8))).toBe(true);
  for (const text of rejectedText) expect(sendMessageSchema.safeParse({ text }).success, JSON.stringify(text.slice(0, 8))).toBe(false);
  expect(sendMessageSchema.parse({ text: "a\nb" }).text).toBe("a\nb");
});

it("rejects contradictory or out-of-range message pagination", () => {
  for (const query of [
    { before: "5", after: "1" },
    { limit: "0" },
    { limit: "51" },
    { limit: "abc" },
    { before: "-1" },
    { after: "1.5" },
    { after: "99999999999" },
    { cursor: "abc" },
  ]) {
    expect(messageQuerySchema.safeParse(query).success).toBe(false);
  }
  for (const query of [{ limit: "51" }, { limit: "0" }, { cursor: "" }, { accountId: id }]) {
    expect(inboxQuerySchema.safeParse(query).success).toBe(false);
  }
});

it("rejects a non-uuid Idempotency-Key and invalid read positions", () => {
  for (const key of [undefined, "", "key-1", "10000000-0000-4000-8000"]) expect(chatUuid.safeParse(key).success).toBe(false);
  for (const body of [{}, { seq: -1 }, { seq: 1.5 }, { seq: "3" }, { seq: 1, accountId: id }]) {
    expect(markReadSchema.safeParse(body).success).toBe(false);
  }
});
