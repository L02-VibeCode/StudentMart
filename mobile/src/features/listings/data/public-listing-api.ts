import type { HomeListingType, PublicListingCard } from "../business/home-model";
import type { PublicListingDetail } from "../business/listing-detail-model";

/**
 * Strict reader for the public listing endpoints (`GET /api/v1/listings` and
 * `GET /api/v1/listings/{id}`). Response shapes follow docs/contracts/listings.openapi.yaml.
 * Unknown or inconsistent payloads are rejected instead of being cast with `as`, so the
 * screen models can show an honest error state rather than render a half-parsed listing.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LISTING_TYPES = ["SELL", "BUY", "EXCHANGE"] as const;
const CONDITIONS = ["USED_GOOD", "USED_FAIR", "NEEDS_REPAIR"] as const;
const COMPLETIONS = ["SOLD", "FOUND", "EXCHANGED"] as const;
const LIFECYCLES = ["OPEN", "COMPLETED", "CLOSED", "REMOVED"] as const;
const MAX_CURSOR = 1024;

type JsonRecord = Record<string, unknown>;

function invalid(): Error {
  return new Error("Máy chủ trả về dữ liệu tin đăng không hợp lệ.");
}
function record(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;
}
function uuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
function iso(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function money(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000_000;
}
function nullableMoney(value: unknown): number | null {
  if (value === null) return null;
  if (money(value)) return value;
  throw invalid();
}
function text(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || Array.from(value).length > max) throw invalid();
  return value;
}
function listingType(value: unknown): HomeListingType {
  if (typeof value !== "string" || !(LISTING_TYPES as readonly string[]).includes(value)) throw invalid();
  return value as HomeListingType;
}
function condition(value: unknown): PublicListingDetail["condition"] {
  if (typeof value !== "string" || !(CONDITIONS as readonly string[]).includes(value)) throw invalid();
  return value as PublicListingDetail["condition"];
}
export function parseLookup(value: unknown): { id: string; name: string } {
  const v = record(value);
  if (!v || !uuid(v.id) || typeof v.name !== "string" || !v.name.trim() || Array.from(v.name).length > 200) throw invalid();
  return { id: v.id.toLowerCase(), name: v.name };
}
function owner(value: unknown): PublicListingDetail["owner"] {
  const v = record(value);
  if (!v || !uuid(v.id) || typeof v.displayName !== "string" || !v.displayName.trim() || Array.from(v.displayName).length > 100) throw invalid();
  if (!(v.avatarUrl === null || (typeof v.avatarUrl === "string" && v.avatarUrl.startsWith("https://")))) throw invalid();
  return { id: v.id.toLowerCase(), displayName: v.displayName, avatarUrl: v.avatarUrl };
}
function cursorValue(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length < 1 || value.length > MAX_CURSOR) throw invalid();
  return value;
}

/** One card of `GET /api/v1/listings`. `expected` enforces the type the screen asked for. */
export function parsePublicCard(value: unknown, expected?: HomeListingType): PublicListingCard {
  const v = record(value);
  if (!v) throw invalid();
  const type = listingType(v.type);
  if (expected && type !== expected) throw invalid();
  const id = v.id;
  if (!uuid(id)) throw invalid();
  const title = text(v.title, 120);
  parseLookup(v.category);
  const area = parseLookup(v.area);
  const author = owner(v.owner);
  const createdAt = v.createdAt;
  if (!iso(createdAt)) throw invalid();
  const thumbnailUrl = v.thumbnailUrl;
  if (!(thumbnailUrl === null || (typeof thumbnailUrl === "string" && thumbnailUrl.startsWith("https://")))) throw invalid();
  let price: number | null = null;
  if (type === "SELL") {
    if (!money(v.price)) throw invalid();
    price = v.price;
  } else if (type === "BUY") {
    nullableMoney(v.budget);
  } else if (typeof v.exchangeWanted !== "string" || !v.exchangeWanted.trim() || Array.from(v.exchangeWanted).length > 2000) {
    throw invalid();
  }
  return {
    id: id.toLowerCase(),
    type,
    title,
    coverUrl: thumbnailUrl,
    price,
    budget: type === "BUY" ? nullableMoney(v.budget) : null,
    exchangeWanted: type === "EXCHANGE" ? v.exchangeWanted as string : null,
    ownerName: author.displayName,
    areaName: area.name,
    createdAt,
  };
}

/** `GET /api/v1/listings` page: `{ items, nextCursor }`. */
export function parsePublicListingPage(body: unknown, expected?: HomeListingType): { items: PublicListingCard[]; nextCursor: string | null } {
  const page = record(body);
  if (!page || !Array.isArray(page.items) || page.items.length > 50) throw invalid();
  return { items: page.items.map(item => parsePublicCard(item, expected)), nextCursor: cursorValue(page.nextCursor) };
}

/** `GET /api/v1/listings/{id}`: the full public projection. */
export function parsePublicDetail(value: unknown, expectedId: string): PublicListingDetail {
  const v = record(value);
  if (!v) throw invalid();
  const id = v.id;
  if (!uuid(id) || id.toLowerCase() !== expectedId.toLowerCase()) throw invalid();
  const type = listingType(v.type);
  const createdAt = v.createdAt, updatedAt = v.updatedAt;
  if (!iso(createdAt) || !iso(updatedAt)) throw invalid();
  const description = v.description;
  if (typeof description !== "string" || !description.trim() || Array.from(description).length > 5000) throw invalid();
  if (!Array.isArray(v.images) || v.images.length > 8) throw invalid();
  const images = v.images.map(raw => {
    const image = record(raw);
    if (!image || !uuid(image.id) || typeof image.url !== "string" || !image.url.startsWith("https://")
      || !Number.isInteger(image.width) || (image.width as number) < 1 || !Number.isInteger(image.height) || (image.height as number) < 1) throw invalid();
    return { id: image.id.toLowerCase(), url: image.url, width: image.width as number, height: image.height as number };
  });
  const lifecycleRaw = record(v.lifecycle);
  if (!lifecycleRaw || typeof lifecycleRaw.status !== "string" || !(LIFECYCLES as readonly string[]).includes(lifecycleRaw.status)) throw invalid();
  const status = lifecycleRaw.status as PublicListingDetail["lifecycle"]["status"];
  const completionRaw = lifecycleRaw.completion;
  if (status === "COMPLETED") {
    if (typeof completionRaw !== "string" || !(COMPLETIONS as readonly string[]).includes(completionRaw)) throw invalid();
  } else if (completionRaw !== null) throw invalid();
  const completion = status === "COMPLETED" ? completionRaw as PublicListingDetail["lifecycle"]["completion"] : null;
  let price: number | null = null;
  if (type === "SELL") {
    if (!money(v.price)) throw invalid();
    price = v.price;
  }
  return {
    id: id.toLowerCase(),
    type,
    title: text(v.title, 120),
    description,
    images,
    category: parseLookup(v.category),
    area: parseLookup(v.area),
    owner: owner(v.owner),
    lifecycle: { status, completion },
    price,
    budget: type === "BUY" ? nullableMoney(v.budget) : null,
    exchangeWanted: type === "EXCHANGE" ? text(v.exchangeWanted, 2000) : null,
    condition: type === "BUY" ? null : condition(v.condition),
    createdAt,
    updatedAt,
  };
}

/** GET a public endpoint with a bounded wait, and treat any non-2xx as a real error. */
export async function fetchPublicJson(request: typeof fetch, url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await request(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Public listing request failed (${response.status})`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
