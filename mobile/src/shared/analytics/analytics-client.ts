export type AnalyticsCategory = "INTERACTION" | "RELIABILITY" | "PERFORMANCE";
export type AnalyticsPlatform = "android" | "ios" | "web";

export type ClientAnalyticsEvent = {
  sessionId: string;
  category: AnalyticsCategory;
  eventName: string;
  screen?: string | null;
  platform: AnalyticsPlatform;
  appVersion?: string | null;
  durationMs?: number | null;
  statusCode?: number | null;
  errorCode?: string | null;
  metadata?: Record<string, string | number | boolean | null> | null;
  occurredAt: string;
};

type ParsedSentryDsn = {
  envelopeUrl: string;
  dsn: string;
  publicKey: string;
};

export function parseSentryDsn(raw: string | undefined | null): ParsedSentryDsn | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, "").split("/")[0];
    if (!publicKey || !projectId || !parsed.host) return null;
    const protocol = parsed.protocol === "http:" ? "http:" : "https:";
    return {
      dsn: raw.trim(),
      publicKey,
      envelopeUrl: `${protocol}//${parsed.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

function randomId(): string {
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  return bytes.map(b => b.toString(16).padStart(2, "0")).join("");
}

export function createAnalyticsClient({
  apiOrigin,
  platform,
  appVersion = "0.1.0",
  sentryDsn,
  getToken,
  request = fetch,
}: {
  apiOrigin: string;
  platform: AnalyticsPlatform;
  appVersion?: string;
  sentryDsn?: string;
  getToken?: () => string | null;
  request?: typeof fetch;
}) {
  const base = apiOrigin.replace(/\/+$/, "");
  const sessionId = `sm-${randomId().slice(0, 20)}`;
  const sentry = parseSentryDsn(sentryDsn);
  let queue: ClientAnalyticsEvent[] = [];
  let flushing = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function scheduleFlush() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, 8_000);
  }

  function enqueue(
    category: AnalyticsCategory,
    eventName: string,
    extra: {
      screen?: string | null;
      durationMs?: number | null;
      statusCode?: number | null;
      errorCode?: string | null;
      metadata?: Record<string, string | number | boolean | null> | null;
    } = {},
  ) {
    queue.push({
      sessionId,
      category,
      eventName,
      screen: extra.screen ?? null,
      platform,
      appVersion,
      durationMs: extra.durationMs ?? null,
      statusCode: extra.statusCode ?? null,
      errorCode: extra.errorCode ?? null,
      metadata: extra.metadata ?? null,
      occurredAt: new Date().toISOString(),
    });
    if (queue.length >= 10) {
      void flush();
    } else {
      scheduleFlush();
    }
  }

  async function flush(): Promise<void> {
    if (flushing || queue.length === 0) return;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const batch = queue.splice(0, 50);
    flushing = true;
    try {
      const token = getToken?.() ?? null;
      await request(`${base}/api/v1/analytics/events`, {
        method: "POST",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ events: batch }),
      });
    } catch {
      // Telemetry must never interrupt user flows; keep up to 50 most recent events.
      queue = [...batch, ...queue].slice(-50);
    } finally {
      flushing = false;
    }
  }

  async function reportToSentry(error: unknown, screen: string | null, errorCode: string) {
    if (!sentry) return;
    const message = error instanceof Error ? error.message : String(error ?? errorCode);
    const type = error instanceof Error ? error.name : errorCode;
    const eventId = randomId();
    const header = JSON.stringify({ event_id: eventId, dsn: sentry.dsn });
    const itemHeader = JSON.stringify({ type: "event" });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: errorCode === "APP_CRASH" ? "fatal" : "error",
      release: `studentmart-mobile@${appVersion}`,
      tags: { platform, screen: screen ?? "unknown", errorCode },
      exception: { values: [{ type, value: message.slice(0, 400) }] },
    });
    try {
      await request(sentry.envelopeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-sentry-envelope",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${sentry.publicKey}, sentry_client=studentmart-mobile/${appVersion}`,
        },
        body: `${header}\n${itemHeader}\n${payload}`,
      });
    } catch {
      // Ignore Sentry transport failures.
    }
  }

  return {
    sessionId,
    sentryEnabled: !!sentry,
    track(
      eventName: string,
      screen?: string | null,
      metadata?: Record<string, string | number | boolean | null>,
    ) {
      enqueue("INTERACTION", eventName, { screen, metadata });
    },
    trackScreen(screen: string) {
      enqueue("INTERACTION", "SCREEN_VIEW", { screen });
    },
    trackPerformance(
      eventName: string,
      durationMs: number,
      screen?: string | null,
      statusCode?: number | null,
    ) {
      enqueue("PERFORMANCE", eventName, {
        screen,
        durationMs: Math.max(0, Math.round(durationMs)),
        statusCode: statusCode ?? null,
      });
    },
    trackError(
      errorCode: string,
      screen?: string | null,
      error?: unknown,
      statusCode?: number | null,
    ) {
      const eventName = errorCode === "APP_CRASH" ? "APP_CRASH" : "API_ERROR";
      enqueue("RELIABILITY", eventName, {
        screen,
        errorCode: errorCode.slice(0, 64),
        statusCode: statusCode ?? null,
      });
      void reportToSentry(error, screen ?? null, errorCode);
      if (errorCode === "APP_CRASH") {
        void flush();
      }
    },
    flush,
    pendingCount: () => queue.length,
  };
}

export type AnalyticsClient = ReturnType<typeof createAnalyticsClient>;
