import * as Sentry from "@sentry/react-native";
import { Platform } from "react-native";

/**
 * Sentry crash / error tracking + performance (app start, screen loads,
 * slow & frozen frames, JS stalls) for the native app.
 *
 * A no-op unless `EXPO_PUBLIC_SENTRY_DSN` is set, and never on in a dev
 * build (`__DEV__`) — dev numbers are meaningless for performance and
 * would only add noise — or on web.
 *
 * Measured automatically once enabled:
 * - App start (cold / warm) — `appStartIntegration`, on by default.
 * - One transaction per screen with time-to-initial-display —
 *   `navigationIntegration` below, wired to expo-router's container in
 *   the root `_layout.tsx`.
 * - Slow / frozen frames and JS event-loop stalls per transaction.
 *
 * Privacy: no PII (`sendDefaultPii` stays false), no session replay, and
 * query strings are dropped from HTTP breadcrumbs (they may carry tokens,
 * e.g. password reset links).
 *
 * See docs/testing/performance-testing.md.
 */

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() || undefined;

export const sentryEnabled = Boolean(dsn) && !__DEV__ && Platform.OS !== "web";

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

function sampleRate(raw: string | undefined, fallback: number): number {
  const value = raw == null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}

function stripQuery(url: unknown): unknown {
  return typeof url === "string" ? url.split("?")[0] : url;
}

Sentry.init({
  dsn,
  enabled: sentryEnabled,
  environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || "production",
  tracesSampleRate: sampleRate(
    process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    0.2,
  ),
  integrations: [navigationIntegration],
  enableNativeFramesTracking: true,
  enableStallTracking: true,
  sendDefaultPii: false,
  beforeBreadcrumb(breadcrumb) {
    if (
      (breadcrumb.category === "fetch" || breadcrumb.category === "xhr") &&
      breadcrumb.data
    ) {
      breadcrumb.data = { ...breadcrumb.data, url: stripQuery(breadcrumb.data.url) };
    }
    return breadcrumb;
  },
});

export { Sentry };
