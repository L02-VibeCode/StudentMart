import type { DataSource } from "typeorm";
import { Account } from "../../accounts/business/account.entity";
import { AuthError } from "../../auth/business/auth-errors";
import { Listing, ListingImage } from "../../listings/business/listing.entity";

export type PublicUserListing = {
  id: string;
  type: "SELL" | "BUY" | "EXCHANGE";
  title: string;
  category: { id: string; name: string };
  area: { id: string; name: string };
  thumbnailUrl: string | null;
  owner: { id: string; displayName: string; avatarUrl: string | null };
  createdAt: string;
  price?: number;
  budget?: number | null;
  condition?: "USED_GOOD" | "USED_FAIR" | "NEEDS_REPAIR";
  exchangeWanted?: string;
};

export type PublicUserProfile = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  area: { id: string; name: string } | null;
  schoolVerification:
    | { status: "VERIFIED"; school: { id: string; name: string } }
    | { status: "UNVERIFIED"; school: null };
  listings: PublicUserListing[];
};

export function toPublicUserProfile(
  account: Pick<Account, "id" | "displayName" | "avatarUrl" | "bio" | "area" | "verification">,
  listings: PublicUserListing[],
): PublicUserProfile {
  const verified = !!(account.verification?.verifiedAt && account.verification.school);
  return {
    id: account.id,
    displayName: account.displayName,
    avatarUrl: account.avatarUrl ?? null,
    bio: account.bio ?? null,
    area: account.area ? { id: account.area.id, name: account.area.name } : null,
    schoolVerification: verified
      ? {
          status: "VERIFIED",
          school: {
            id: account.verification!.school!.id,
            name: account.verification!.school!.name,
          },
        }
      : { status: "UNVERIFIED", school: null },
    listings,
  };
}

export class UsersService {
  constructor(private readonly source: DataSource) {}

  async readPublicProfile(userId: string): Promise<PublicUserProfile> {
    const account = await this.source
      .getRepository(Account)
      .createQueryBuilder("account")
      .addSelect("account.loginDisabledAt")
      .leftJoinAndSelect("account.area", "area")
      .leftJoinAndSelect("account.verification", "verification")
      .leftJoinAndSelect("verification.school", "verifiedSchool")
      .where("account.id = :userId", { userId })
      .getOne();

    if (!account || account.loginDisabledAt) {
      throw new AuthError(404, "NOT_FOUND");
    }

    const rows = await this.source
      .getRepository(Listing)
      .createQueryBuilder("l")
      .innerJoin("l.category", "category")
      .innerJoin("l.area", "area")
      .where('l."ownerId" = :userId AND l.status = :status', { userId, status: "OPEN" })
      .select("l.id", "id")
      .addSelect("l.type", "type")
      .addSelect("l.title", "title")
      .addSelect("l.price", "price")
      .addSelect("l.budget", "budget")
      .addSelect("l.condition", "condition")
      .addSelect("l.exchangeWanted", "exchangeWanted")
      .addSelect("l.createdAt", "createdAt")
      .addSelect("category.id", "categoryId")
      .addSelect("category.name", "categoryName")
      .addSelect("area.id", "areaId")
      .addSelect("area.name", "areaName")
      .orderBy('l."createdAt"', "DESC")
      .addOrderBy("l.id", "DESC")
      .take(20)
      .getRawMany<{
        id: string;
        type: "SELL" | "BUY" | "EXCHANGE";
        title: string;
        price: number | null;
        budget: number | null;
        condition: "USED_GOOD" | "USED_FAIR" | "NEEDS_REPAIR" | null;
        exchangeWanted: string | null;
        createdAt: Date | string;
        categoryId: string;
        categoryName: string;
        areaId: string;
        areaName: string;
      }>();

    const ids = rows.map(row => row.id);
    const thumbnails = ids.length
      ? await this.source
          .getRepository(ListingImage)
          .createQueryBuilder("image")
          .innerJoin("image.media", "media")
          .select("image.listingId", "listingId")
          .addSelect("media.url", "url")
          .where("image.listingId IN (:...ids)", { ids })
          .orderBy("image.listingId", "ASC")
          .addOrderBy("image.position", "ASC")
          .getRawMany<{ listingId: string; url: string | null }>()
      : [];

    const thumbnailByListing = new Map<string, string>();
    for (const image of thumbnails) {
      if (image.url && !thumbnailByListing.has(image.listingId)) {
        thumbnailByListing.set(image.listingId, image.url);
      }
    }

    const listings: PublicUserListing[] = rows.map(row => ({
      id: row.id,
      type: row.type,
      title: row.title,
      category: { id: row.categoryId, name: row.categoryName },
      area: { id: row.areaId, name: row.areaName },
      thumbnailUrl: thumbnailByListing.get(row.id) ?? null,
      owner: {
        id: account.id,
        displayName: account.displayName,
        avatarUrl: account.avatarUrl ?? null,
      },
      createdAt: new Date(row.createdAt).toISOString(),
      ...(row.type === "SELL"
        ? { price: row.price!, condition: row.condition! }
        : row.type === "BUY"
          ? { budget: row.budget }
          : { condition: row.condition!, exchangeWanted: row.exchangeWanted! }),
    }));

    return toPublicUserProfile(account, listings);
  }
}
