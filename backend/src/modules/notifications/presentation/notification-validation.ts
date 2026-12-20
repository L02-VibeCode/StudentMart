import { z } from "zod";

const category = z.enum(["MESSAGE", "LISTING", "ACCOUNT"]);
export const emptySchema = z.strictObject({});
export const notificationParamsSchema = z.strictObject({
  notificationId: z.string().uuid().transform(id => id.toLowerCase()),
});
export const notificationQuerySchema = z.strictObject({
  category: category.optional(),
  unreadOnly: z.enum(["true", "false"]).transform(value => value === "true").default(false),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(1024).optional(),
});
export const readAllSchema = z.strictObject({ category: category.optional() });
export const registerPushTokenSchema = z.strictObject({
  token: z.string().trim().min(10).max(255),
  platform: z.enum(["android", "ios", "web"]),
});
export const unregisterPushTokenSchema = z.strictObject({
  token: z.string().trim().min(10).max(255),
});
export const updatePreferencesSchema = z.strictObject({
  messages: z.boolean().optional(),
  listings: z.boolean().optional(),
  account: z.boolean().optional(),
}).refine(v => Object.keys(v).length > 0);

export type NotificationQuery = z.output<typeof notificationQuerySchema>;
