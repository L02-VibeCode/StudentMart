import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { blockParamsSchema, blockQuerySchema, createReportSchema, emptySchema } from "../../src/modules/moderation/presentation/moderation-validation";

const targetId = randomUUID();
const input = { targetType: "LISTING", targetId, reason: "SPAM" };

it("normalizes UUIDs and blank descriptions", () => {
  const upper = targetId.toUpperCase();
  expect(blockParamsSchema.parse({ accountId: upper })).toEqual({ accountId: targetId });
  expect(createReportSchema.parse({ ...input, targetId: upper })).toEqual({ ...input, description: null });
  expect(createReportSchema.parse({ ...input, description: " \n " }).description).toBeNull();
  expect(blockParamsSchema.safeParse({ accountId: "invalid" }).success).toBe(false);
});

it("counts Unicode code points after trimming and rejects NUL", () => {
  const description = "🙂".repeat(1000);
  expect(createReportSchema.parse({ ...input, reason: "OTHER", description: " " + description + " " }).description).toBe(description);
  for (const value of [description + "a", "a\u0000b", "\u0000", null, 10]) {
    expect(createReportSchema.safeParse({ ...input, description: value }).success).toBe(false);
  }
});

it("requires a nonblank description for OTHER", () => {
  for (const description of [undefined, " ", "\t\n", ""]) {
    expect(createReportSchema.safeParse({ ...input, reason: "OTHER", description }).success).toBe(false);
  }
});

it("rejects invalid targets, reasons, actor fields and unknown keys", () => {
  for (const extra of [{ reason: "BAD" }, { targetType: "MESSAGE" }, { targetId: "bad" },
    { reporterId: targetId }, { blockerId: targetId }, { status: "PENDING" }, { unknown: true }]) {
    expect(createReportSchema.safeParse({ ...input, ...extra }).success).toBe(false);
    expect(emptySchema.safeParse(extra).success).toBe(false);
    expect(blockQuerySchema.safeParse(extra).success).toBe(false);
  }
});

it("defaults to 20 and bounds page sizes and cursor length", () => {
  expect(blockQuerySchema.parse({}).limit).toBe(20);
  expect(blockQuerySchema.parse({ limit: "50" }).limit).toBe(50);
  for (const limit of [0, 51, "1.5", "bad"]) expect(blockQuerySchema.safeParse({ limit }).success).toBe(false);
  for (const cursor of ["", "a".repeat(1025)]) expect(blockQuerySchema.safeParse({ cursor }).success).toBe(false);
});
