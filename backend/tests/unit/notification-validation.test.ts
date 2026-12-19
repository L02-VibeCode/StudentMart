import { expect, it } from "vitest";
import { notificationParamsSchema, notificationQuerySchema, readAllSchema } from "../../src/modules/notifications/presentation/notification-validation";

it("defaults to all states and parses only literal boolean strings", () => {
  expect(notificationQuerySchema.parse({})).toEqual({ limit: 20, unreadOnly: false });
  expect(notificationQuerySchema.parse({ unreadOnly: "false" }).unreadOnly).toBe(false);
  expect(notificationQuerySchema.parse({ unreadOnly: "true" }).unreadOnly).toBe(true);
  for (const unreadOnly of [true, false, "TRUE", "0", "1", "", " false", ["true"]]) {
    expect(notificationQuerySchema.safeParse({ unreadOnly }).success).toBe(false);
  }
});

it("rejects unknown filters, recipient overrides and limits outside 1 to 50", () => {
  for (const input of [{ category: "OTHER" }, { limit: "0" }, { limit: "51" }, { recipientId: "other" }, { extra: 1 }]) {
    expect(notificationQuerySchema.safeParse(input).success).toBe(false);
  }
  expect(notificationQuerySchema.parse({ limit: "50", category: "MESSAGE" }).limit).toBe(50);
});

it("normalizes notification UUIDs and rejects malformed ids", () => {
  const notificationId = "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA";
  expect(notificationParamsSchema.parse({ notificationId }).notificationId).toBe(notificationId.toLowerCase());
  expect(notificationParamsSchema.safeParse({ notificationId: "invalid" }).success).toBe(false);
});

it("accepts an empty read-all body or a known category only", () => {
  expect(readAllSchema.parse({})).toEqual({});
  for (const category of ["MESSAGE", "LISTING", "ACCOUNT"]) expect(readAllSchema.parse({ category })).toEqual({ category });
  for (const input of [undefined, null, { category: "other" }, { recipientId: "other" }]) {
    expect(readAllSchema.safeParse(input).success).toBe(false);
  }
});
