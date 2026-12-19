import { z } from "zod";
import { reportReasons } from "../business/moderation.entity";

const uuid = z.string().uuid().toLowerCase();
export const blockParamsSchema = z.strictObject({ accountId: uuid });
export const emptySchema = z.strictObject({});
export const blockQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(1024).optional(),
});

export const createReportSchema = z.strictObject({
  targetType: z.enum(["LISTING", "ACCOUNT"]),
  targetId: uuid,
  reason: z.enum(reportReasons),
  description: z.string().trim().refine(v => !v.includes("\u0000") && Array.from(v).length <= 1000)
    .optional().transform(v => v || null),
}).refine(v => v.reason !== "OTHER" || v.description !== null, { path: ["description"] });

export type CreateReport = z.output<typeof createReportSchema>;
export type BlockQuery = z.output<typeof blockQuerySchema>;
