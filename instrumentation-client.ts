// Next.js (15.3+) runs this file in the browser before hydration. It replaces
// sentry.client.config.ts, which only ran through withSentryConfig's webpack hook.
//
// The browser SDK plus Replay is ~120 KB gzipped, so it is not imported here
// statically: without NEXT_PUBLIC_SENTRY_DSN (inlined at build time) nothing is
// loaded, and with it the SDK arrives as a separate async chunk instead of
// growing the JS every page needs to hydrate. Events go to the DSN host, which
// lib/security/csp.ts adds to connect-src.
type SentryClient = typeof import("./lib/security/sentry-client");

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
let sentry: SentryClient | undefined;

if (dsn) {
  import("./lib/security/sentry-client")
    .then((client) => {
      client.initSentryClient(dsn);
      sentry = client;
    })
    .catch(() => {
      // Blocked or offline: the app must keep working without error reporting.
    });
}

/** App Router navigation spans (sampled by tracesSampleRate, scrubbed by beforeSendTransaction). */
export function onRouterTransitionStart(href: string, navigationType: string): void {
  sentry?.captureRouterTransitionStart(href, navigationType);
}
