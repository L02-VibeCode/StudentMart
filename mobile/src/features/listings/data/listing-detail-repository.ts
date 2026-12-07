import { ListingDetailError, type ListingDetailRepository } from "../business/listing-detail-model";
/** #49 owns public detail and its privacy contract. Never expose /me/listings as public data. */
export function createListingDetailRepository(): ListingDetailRepository {
  return { async get() { throw new ListingDetailError("UNAVAILABLE", "Public detail is not implemented"); } };
}
