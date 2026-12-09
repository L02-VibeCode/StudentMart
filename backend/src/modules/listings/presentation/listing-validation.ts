import { z } from "zod";
const text = (min: number, max: number) => z.string().trim().refine(v => Array.from(v).length >= min && Array.from(v).length <= max);
const ids = z.array(z.string().uuid().transform(v => v.toLowerCase())).max(8).refine(a => new Set(a).size === a.length);
const common = { title: text(10, 120), description: text(1, 5000), categoryId: z.string().uuid().transform(v => v.toLowerCase()), areaId: z.string().uuid().transform(v => v.toLowerCase()) };
const condition = z.enum(["USED_GOOD", "USED_FAIR", "NEEDS_REPAIR"]);
const money = z.number().int().min(0).max(1000000000);
export const createListingSchema = z.discriminatedUnion("type", [
    z.strictObject({ ...common, type: z.literal("SELL"), condition, price: money, mediaIds: ids.refine(a => a.length >= 1) }),
    z.strictObject({ ...common, type: z.literal("BUY"), budget: money.nullable(), mediaIds: ids }),
    z.strictObject({ ...common, type: z.literal("EXCHANGE"), condition, exchangeWanted: text(1, 2000), mediaIds: ids.refine(a => a.length >= 1) })
]);
export type CreateListingInput = z.output<typeof createListingSchema>;
export const listingUuid = z.string().uuid().transform(v => v.toLowerCase());
const expectedVersion = z.number().int().min(1);
export const updateListingSchema = z.discriminatedUnion("type", [
    createListingSchema.options[0].extend({ expectedVersion }),
    createListingSchema.options[1].extend({ expectedVersion }),
    createListingSchema.options[2].extend({ expectedVersion }),
]);
export type UpdateListingInput = CreateListingInput & {
    expectedVersion: number;
};
export const transitionListingSchema = z.strictObject({ action: z.enum(["COMPLETE", "CLOSE", "REMOVE"]), expectedVersion: z.number().int().min(1) });
export const ownListingQuerySchema = z.strictObject({ status: z.enum(["OPEN", "COMPLETED", "CLOSED", "REMOVED"]).optional(), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().min(1).max(1024).optional() });
const publicMoneyQuery = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(1000000000));
const publicFilterText = z.string().trim().refine(v => Array.from(v).length <= 120);
export const publicListingQuerySchema = z.strictObject({
    q: publicFilterText.optional().transform(v => v || undefined),
    type: z.enum(["SELL", "BUY", "EXCHANGE"]).optional(),
    categoryId: z.string().uuid().transform(v => v.toLowerCase()).optional(),
    areaId: z.string().uuid().transform(v => v.toLowerCase()).optional(),
    minPrice: publicMoneyQuery.optional(),
    maxPrice: publicMoneyQuery.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().min(1).max(1024).optional(),
}).refine(v => v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice, {
    message: "minPrice must be less than or equal to maxPrice",
    path: ["maxPrice"],
});
export type PublicListingQuery = z.output<typeof publicListingQuerySchema>;
