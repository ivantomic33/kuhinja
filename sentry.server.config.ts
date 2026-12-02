import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent, sentryTracesSampleRate } from "./lib/security/sentry-scrub";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: sentryTracesSampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE),
  sendDefaultPii: false,
  // Strip emails, tokens, query values, cookies and auth headers before anything leaves.
  beforeSend: scrubSentryEvent,
  beforeSendTransaction: scrubSentryEvent,
  debug: false,
});
