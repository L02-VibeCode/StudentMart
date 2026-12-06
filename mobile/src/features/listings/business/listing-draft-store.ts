import type { ListingDraft, CreateListingInput, OwnListing } from "./listing-create";
import { emptyListingDraft } from "./listing-create";
import type { ListingImageEntry } from "./listing-media-model";
export type DraftAttempt = { key: string; input: CreateListingInput & { expectedVersion?: number }; id?: string };
export type ListingDraftContent = { draft: ListingDraft; attempt: DraftAttempt | null; listing: OwnListing | null };
export type ListingDraftDocument = { version: 1; accountId: string; draftId: string; content: ListingDraftContent; images: ListingImageEntry[] };
export interface ListingDraftStore {
 read(accountId: string, draftId: string): Promise<ListingDraftDocument | null>;
 write(document: ListingDraftDocument): Promise<void>;
 remove(accountId: string, draftId: string): Promise<void>;
 clearAccount(accountId: string): Promise<void>;
}
export function parseDraftDocument(raw: unknown, accountId: string, draftId: string): ListingDraftDocument {
 const d = raw as ListingDraftDocument;
 if (!d || d.version !== 1 || d.accountId !== accountId || d.draftId !== draftId || !d.content || !Array.isArray(d.images) || d.images.length > 8) throw new Error("Unsupported or corrupt draft");
 const draft = d.content.draft;
 if (!draft || Object.keys(emptyListingDraft()).some(k => typeof draft[k as keyof ListingDraft] !== "string") || !["SELL","BUY","EXCHANGE"].includes(draft.type) || !["USED_GOOD","USED_FAIR","NEEDS_REPAIR"].includes(draft.condition)) throw new Error("Corrupt draft fields");
 if (JSON.stringify(d).length > 150000) throw new Error("Draft too large");
 const a = d.content.attempt;
 if (a && (typeof a.key !== "string" || !/^[0-9a-f-]{36}$/i.test(a.key) || !a.input || !["SELL","BUY","EXCHANGE"].includes(a.input.type) || !Array.isArray(a.input.mediaIds) || a.input.mediaIds.some(id => typeof id !== "string") || ["title","description","categoryId","areaId"].some(k => typeof (a.input as unknown as Record<string, unknown>)[k] !== "string") || (a.id !== undefined && typeof a.id !== "string"))) throw new Error("Corrupt submission checkpoint");
 if (draftId !== "create" && (!d.content.listing || typeof d.content.listing.id !== "string" || d.content.listing.id !== draftId.slice(5) || !Number.isInteger(d.content.listing.version))) throw new Error("Corrupt edit baseline");
 for (const e of d.images) if (!e || typeof e.key !== "string" || !e.asset || typeof e.asset.uri !== "string" || typeof e.asset.name !== "string" || !["local","uploading","confirmed","error"].includes(e.status) || (e.media && (typeof e.media.id !== "string" || typeof e.media.url !== "string" || !Number.isFinite(Date.parse(e.media.expiresAt))))) throw new Error("Corrupt draft image");
 // Only declared fields are passed on, never credentials/extra storage data.
 return { version: 1, accountId, draftId, content: { draft: Object.fromEntries(Object.keys(emptyListingDraft()).map(k => [k, draft[k as keyof ListingDraft]])) as ListingDraft, attempt: a ? JSON.parse(JSON.stringify(a)) : null, listing: d.content.listing }, images: d.images };
}
