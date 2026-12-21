import { describe, expect, it, vi } from "vitest";
import { createAnalyticsClient, parseSentryDsn } from "../../src/shared/analytics/analytics-client";

describe("analytics client", () => {
  it("parses valid Sentry DSN into an envelope endpoint and rejects invalid DSNs", () => {
    const parsed = parseSentryDsn("https://abc123key@o12345.ingest.sentry.io/67890");
    expect(parsed).toEqual({
      dsn: "https://abc123key@o12345.ingest.sentry.io/67890",
      publicKey: "abc123key",
      envelopeUrl: "https://o12345.ingest.sentry.io/api/67890/envelope/",
    });
    expect(parseSentryDsn("not-a-url")).toBeNull();
    expect(parseSentryDsn("")).toBeNull();
  });

  it("batches events and posts them to /api/v1/analytics/events on flush", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ accepted: 2 }), { status: 202 }));
    const client = createAnalyticsClient({
      apiOrigin: "https://api.example.com/",
      platform: "android",
      appVersion: "0.1.0",
      request: request as unknown as typeof fetch,
    });

    client.trackScreen("home");
    client.track("SEARCH_PERFORMED", "home", { type: "SELL" });
    expect(client.pendingCount()).toBe(2);

    await client.flush();
    expect(client.pendingCount()).toBe(0);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/api/v1/analytics/events");
    const parsed = JSON.parse(String(init.body));
    expect(parsed.events).toHaveLength(2);
    expect(parsed.events[0].eventName).toBe("SCREEN_VIEW");
    expect(parsed.events[1].eventName).toBe("SEARCH_PERFORMED");
  });
});
