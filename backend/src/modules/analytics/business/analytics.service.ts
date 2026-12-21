import { createHash } from "node:crypto";
import { DataSource } from "typeorm";
import { z } from "zod";
import { AuthSession } from "../../auth/business/auth-session.entity";
import { AnalyticsEvent, type AnalyticsCategory, type AnalyticsPlatform } from "./analytics-event.entity";

const FORBIDDEN_META_KEYS = /password|token|secret|authorization|cookie|email|phone|otp|code|message|body/i;

const scalarSchema = z.union([z.string().max(120), z.number().finite(), z.boolean(), z.null()]);

const singleEventSchema = z.strictObject({
  sessionId: z.string().trim().min(4).max(64),
  category: z.enum(["INTERACTION", "RELIABILITY", "PERFORMANCE"]),
  eventName: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/),
  screen: z.string().trim().min(1).max(64).nullable().optional(),
  platform: z.enum(["android", "ios", "web", "backend"]),
  appVersion: z.string().trim().min(1).max(32).nullable().optional(),
  durationMs: z.number().int().min(0).max(600_000).nullable().optional(),
  statusCode: z.number().int().min(100).max(599).nullable().optional(),
  errorCode: z.string().trim().min(1).max(64).nullable().optional(),
  metadata: z.record(z.string().max(40), scalarSchema).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
});

export const ingestAnalyticsBatchSchema = z.strictObject({
  events: z.array(singleEventSchema).min(1).max(50),
});

export function sanitizeMetadata(
  raw: Record<string, string | number | boolean | null> | null | undefined,
): Record<string, string | number | boolean | null> | null {
  if (!raw) return null;
  const out: Record<string, string | number | boolean | null> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (count >= 16) break;
    if (FORBIDDEN_META_KEYS.test(key)) continue;
    out[key] = value;
    count++;
  }
  return count > 0 ? out : null;
}

function pct(part: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((part / total) * 1000) / 10;
}

export class AnalyticsService {
  constructor(private readonly source: DataSource) {}

  async resolveAccountId(authorization: string | undefined): Promise<string | null> {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization ?? "");
    if (!match) return null;
    try {
      const tokenHash = createHash("sha256").update(match[1]).digest("hex");
      const session = await this.source
        .getRepository(AuthSession)
        .createQueryBuilder("s")
        .select(["s.accountId", "s.revokedAt", "s.expiresAt"])
        .where("s.tokenHash = :tokenHash", { tokenHash })
        .getOne();
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        return null;
      }
      return session.accountId;
    } catch {
      return null;
    }
  }

  async ingest(input: unknown, accountId: string | null): Promise<{ accepted: number }> {
    const parsed = ingestAnalyticsBatchSchema.parse(input);
    const repo = this.source.getRepository(AnalyticsEvent);
    const now = Date.now();
    const rows = parsed.events.map(item => {
      const occurredMs = item.occurredAt ? Date.parse(item.occurredAt) : NaN;
      // Accept client timestamps within +/- 24h; otherwise fall back to server time.
      const createdAt =
        Number.isFinite(occurredMs) && Math.abs(now - occurredMs) <= 24 * 60 * 60 * 1000
          ? new Date(occurredMs)
          : new Date(now);
      return repo.create({
        sessionId: item.sessionId,
        accountId,
        category: item.category as AnalyticsCategory,
        eventName: item.eventName,
        screen: item.screen ?? null,
        platform: item.platform as AnalyticsPlatform,
        appVersion: item.appVersion ?? null,
        durationMs: item.durationMs ?? null,
        statusCode: item.statusCode ?? null,
        errorCode: item.errorCode ?? null,
        metadata: sanitizeMetadata(item.metadata),
        createdAt,
      });
    });

    await repo.insert(rows);
    return { accepted: rows.length };
  }

  async summary(daysRaw?: string) {
    const parsedDays = Number.parseInt(daysRaw ?? "7", 10);
    const windowDays = Number.isFinite(parsedDays) ? Math.min(90, Math.max(1, parsedDays)) : 7;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

    const [totalsRow] = await this.source.query(
      `SELECT
        COUNT(*)::int AS "totalEvents",
        COUNT(DISTINCT "sessionId")::int AS "uniqueSessions",
        COUNT(DISTINCT "accountId")::int AS "uniqueUsers",
        COUNT(*) FILTER (WHERE "eventName" = 'APP_CRASH')::int AS "crashCount",
        COUNT(*) FILTER (WHERE "category" = 'RELIABILITY' AND "eventName" <> 'APP_CRASH')::int AS "clientErrorCount",
        COUNT(*) FILTER (WHERE "eventName" = 'API_ERROR')::int AS "apiErrorCount"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1`,
      [since],
    );

    const topScreens = await this.source.query(
      `SELECT "screen", COUNT(*)::int AS "views"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1 AND "eventName" = 'SCREEN_VIEW' AND "screen" IS NOT NULL
       GROUP BY "screen"
       ORDER BY "views" DESC
       LIMIT 12`,
      [since],
    );

    const featureUsage = await this.source.query(
      `SELECT "eventName", COUNT(*)::int AS "count"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1 AND "category" = 'INTERACTION'
       GROUP BY "eventName"
       ORDER BY "count" DESC
       LIMIT 20`,
      [since],
    );

    const errorsByCode = await this.source.query(
      `SELECT COALESCE("errorCode", 'UNKNOWN') AS "errorCode", COUNT(*)::int AS "count"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1 AND "category" = 'RELIABILITY'
       GROUP BY COALESCE("errorCode", 'UNKNOWN')
       ORDER BY "count" DESC
       LIMIT 12`,
      [since],
    );

    const [latencyRow] = await this.source.query(
      `SELECT
        COUNT("durationMs")::int AS "count",
        COALESCE(ROUND(AVG("durationMs"))::int, 0) AS "avg",
        COALESCE(ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "durationMs"))::int, 0) AS "p50",
        COALESCE(ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "durationMs"))::int, 0) AS "p95"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1 AND "durationMs" IS NOT NULL`,
      [since],
    );

    const platforms = await this.source.query(
      `SELECT "platform", COUNT(*)::int AS "events"
       FROM "AnalyticsEvent"
       WHERE "createdAt" >= $1
       GROUP BY "platform"
       ORDER BY "events" DESC`,
      [since],
    );

    const countOf = (name: string) => {
      const found = (featureUsage as { eventName: string; count: number }[]).find(
        row => row.eventName === name,
      );
      return found ? Number(found.count) : 0;
    };

    const composeOpened = countOf("COMPOSE_OPENED");
    const listingCreated = countOf("LISTING_CREATED");
    const searchPerformed = countOf("SEARCH_PERFORMED");
    const listingViewed = countOf("LISTING_VIEWED");
    const chatOpened = countOf("CHAT_OPENED");
    const messageSent = countOf("MESSAGE_SENT");

    return {
      windowDays,
      generatedAt: new Date().toISOString(),
      interaction: {
        totalEvents: Number(totalsRow?.totalEvents ?? 0),
        uniqueSessions: Number(totalsRow?.uniqueSessions ?? 0),
        uniqueUsers: Number(totalsRow?.uniqueUsers ?? 0),
        topScreens,
        featureUsage,
        funnels: {
          listingCreation: {
            started: composeOpened,
            completed: listingCreated,
            completionRatePct: pct(listingCreated, composeOpened),
          },
          discoveryToDetail: {
            searches: searchPerformed,
            detailViews: listingViewed,
          },
          chatEngagement: {
            opened: chatOpened,
            messagesSent: messageSent,
          },
        },
      },
      reliability: {
        crashCount: Number(totalsRow?.crashCount ?? 0),
        clientErrorCount: Number(totalsRow?.clientErrorCount ?? 0),
        apiErrorCount: Number(totalsRow?.apiErrorCount ?? 0),
        errorsByCode,
        latencyMs: {
          samples: Number(latencyRow?.count ?? 0),
          avg: Number(latencyRow?.avg ?? 0),
          p50: Number(latencyRow?.p50 ?? 0),
          p95: Number(latencyRow?.p95 ?? 0),
        },
      },
      platforms,
    };
  }
}
