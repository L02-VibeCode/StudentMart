import { describe, expect, it, vi } from "vitest";
import type { DataSource } from "typeorm";
import { AnalyticsService, sanitizeMetadata } from "../../src/modules/analytics/business/analytics.service";

describe("AnalyticsService", () => {
  it("strips sensitive keys from metadata and caps entries", () => {
    const cleaned = sanitizeMetadata({
      listingType: "SELL",
      password: "secret",
      accessToken: "tok",
      userEmail: "a@b.com",
      resultCount: 12,
    });
    expect(cleaned).toEqual({ listingType: "SELL", resultCount: 12 });
  });

  it("validates and ingests a sanitized event batch", async () => {
    const insert = vi.fn(async () => ({}));
    const create = vi.fn((row: unknown) => row);
    const source = {
      getRepository: () => ({ create, insert }),
    } as unknown as DataSource;

    const service = new AnalyticsService(source);
    const result = await service.ingest(
      {
        events: [
          {
            sessionId: "sess-123456",
            category: "INTERACTION",
            eventName: "SCREEN_VIEW",
            screen: "home",
            platform: "android",
            appVersion: "0.1.0",
            metadata: { token: "must-strip", tab: "browse" },
          },
        ],
      },
      "00000000-0000-4000-8000-000000000001",
    );

    expect(result).toEqual({ accepted: 1 });
    expect(insert).toHaveBeenCalledTimes(1);
    const saved = (insert.mock.calls[0] as unknown[])[0] as { metadata: Record<string, unknown> }[];
    expect(saved[0].metadata).toEqual({ tab: "browse" });
  });
});
