import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent, sentryTracesSampleRate } from "./sentry-scrub";

/** Browser Sentry. Loaded on demand by instrumentation-client.ts, only when a DSN is configured. */
export function initSentryClient(dsn: string): void {
  Sentry.init({
    dsn,
    tracesSampleRate: sentryTracesSampleRate(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE),
    sendDefaultPii: false,
    // Strip emails, tokens, query values, cookies and auth headers before anything leaves.
    beforeSend: scrubSentryEvent,
    beforeSendTransaction: scrubSentryEvent,
    debug: false,
    // Replays only around errors, never whole sessions; prices, recipes and staff names stay masked.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        maskAllInputs: true,
        blockAllMedia: true,
        networkDetailAllowUrls: [],
      }),
    ],
  });
}

export const captureRouterTransitionStart = Sentry.captureRouterTransitionStart;
