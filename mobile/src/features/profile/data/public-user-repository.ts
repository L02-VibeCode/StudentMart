import type { PublicListingCard } from "../../listings/business/home-model";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PublicUserProfileData = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  areaName: string | null;
  verified: boolean;
  schoolName: string | null;
  listings: PublicListingCard[];
};

function safeHttps(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function parsePublicUserProfile(body: unknown): PublicUserProfileData {
  const user = (body as { user?: Record<string, unknown> } | null)?.user;
  if (!user || typeof user.id !== "string" || !UUID.test(user.id) || typeof user.displayName !== "string") {
    throw new Error("Dữ liệu hồ sơ không hợp lệ.");
  }
  const verification = user.schoolVerification as { status?: unknown; school?: { name?: unknown } | null } | undefined;
  const verified = verification?.status === "VERIFIED";
  const schoolName =
    verified && typeof verification?.school?.name === "string" ? verification.school.name : null;
  const area = user.area as { name?: unknown } | null | undefined;
  const areaName = typeof area?.name === "string" ? area.name : null;
  const rawListings = Array.isArray(user.listings) ? user.listings : [];
  const listings: PublicListingCard[] = rawListings
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .filter(
      item =>
        typeof item.id === "string" &&
        UUID.test(item.id) &&
        (item.type === "SELL" || item.type === "BUY" || item.type === "EXCHANGE") &&
        typeof item.title === "string",
    )
    .map(item => ({
      id: item.id as string,
      type: item.type as "SELL" | "BUY" | "EXCHANGE",
      title: item.title as string,
      coverUrl: safeHttps(item.thumbnailUrl),
      price: typeof item.price === "number" ? item.price : null,
      budget: typeof item.budget === "number" ? item.budget : null,
      exchangeWanted: typeof item.exchangeWanted === "string" ? item.exchangeWanted : null,
      ownerName: user.displayName as string,
      areaName:
        typeof (item.area as { name?: unknown } | undefined)?.name === "string"
          ? ((item.area as { name: string }).name)
          : areaName ?? "",
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
    }));

  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: safeHttps(user.avatarUrl),
    bio: typeof user.bio === "string" && user.bio.trim() ? user.bio.trim() : null,
    areaName,
    verified,
    schoolName,
    listings,
  };
}

export function createPublicUserRepository(origin: string, request: typeof fetch = fetch) {
  const base = origin.replace(/\/+$/, "");
  return {
    async get(userId: string): Promise<PublicUserProfileData> {
      if (!UUID.test(userId)) throw new Error("Mã người dùng không hợp lệ.");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await request(`${base}/api/v1/users/${encodeURIComponent(userId)}`, {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? "Tài khoản này không còn khả dụng."
              : "Chưa tải được hồ sơ người dùng. Vui lòng thử lại.",
          );
        }
        return parsePublicUserProfile(body);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
