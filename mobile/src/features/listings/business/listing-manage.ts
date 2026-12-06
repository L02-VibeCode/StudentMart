import type { CreateListingInput, OwnListing, ListingSubmission } from "./listing-create";
export type ListingAction = "COMPLETE" | "CLOSE" | "REMOVE";
export type ListingPage = { items: OwnListing[]; nextCursor: string | null };
export type ListingManageRepository = {
  list(status: string, cursor?: string): Promise<ListingPage>;
  get(id: string): Promise<OwnListing>;
  update(id: string, input: CreateListingInput & { expectedVersion: number }, key: string): Promise<OwnListing>;
  transition(id: string, action: ListingAction, expectedVersion: number, key: string): Promise<OwnListing>;
  submission(key: string): Promise<ListingSubmission | null>;
};
export function listingStatus(listing: OwnListing): string {
  return listing.lifecycle.status === "COMPLETED" ? listing.type === "SELL" ? "Đã bán" : listing.type === "BUY" ? "Đã tìm được" : "Đã trao đổi"
    : listing.lifecycle.status === "OPEN" ? "Đang mở" : listing.lifecycle.status === "CLOSED" ? "Đã đóng" : listing.lifecycle.removalActor === "ADMIN" ? "Bị quản trị viên gỡ" : "Đã gỡ";
}
