import { expect, it } from "vitest";
import { publicListingQuerySchema } from "../../src/modules/listings/presentation/listing-validation";

const id = "10000000-0000-4000-8000-000000000001";

it("normalizes public filters and applies documented defaults", () => {
  expect(publicListingQuerySchema.parse({ q: "  books ", type: "SELL", categoryId: id.toUpperCase(), minPrice: "0" }))
    .toEqual({ q: "books", type: "SELL", categoryId: id, minPrice: 0, limit: 20 });
  expect(publicListingQuerySchema.parse({ q: "   " })).toEqual({ limit: 20 });
});

it("rejects malformed, contradictory or unsupported public query parameters", () => {
  for (const query of [
    { type: "ALL" },
    { categoryId: "not-an-id" },
    { minPrice: "-1" },
    { maxPrice: "1.5" },
    { minPrice: "100", maxPrice: "99" },
    { minPrice: "1000000001" },
    { limit: "51" },
    { ownerId: id },
    { cursor: "x".repeat(1025) },
  ]) {
    expect(publicListingQuerySchema.safeParse(query).success).toBe(false);
  }
});
