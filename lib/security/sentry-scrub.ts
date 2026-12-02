import type { Event } from "@sentry/nextjs";

/**
 * Privacy filter shared by every Sentry.init (server, edge, client).
 * Events leave our infrastructure, so strip what can identify a person or
 * grant access: emails, query/fragment values (OAuth `code`, reset tokens,
 * Supabase filters like `email=eq.…`), share/invite tokens in paths, auth
 * headers, cookies, request bodies and everything on `user` except its id.
 */

const FILTERED = "[Filtered]";
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_IN_TEXT = /https?:\/\/[^\s"'<>]+/gi;
// Public share links (/r/<token>) and admin invites (/invite/<token>) are bearer secrets.
const TOKEN_PATH = /\/(r|invite)\/[^/?#\s"'<>]+/g;
const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "apikey",
  "x-api-key",
  "x-supabase-auth",
  "paddle-signature",
  "x-forwarded-for",
  "x-real-ip",
  "cf-connecting-ip",
  "true-client-ip",
]);

function scrubPath(value: string): string {
  return value.replace(TOKEN_PATH, "/$1/[token]").replace(EMAIL, FILTERED);
}

/** Keep scheme/host/path (tokens masked), keep query keys, drop every query value and the fragment. */
export function scrubUrl(value: string): string {
  const hashAt = value.indexOf("#");
  const withoutHash = hashAt >= 0 ? value.slice(0, hashAt) : value;
  const queryAt = withoutHash.indexOf("?");
  const base = scrubPath(queryAt >= 0 ? withoutHash.slice(0, queryAt) : withoutHash);
  const query =
    queryAt >= 0
      ? "?" +
        withoutHash
          .slice(queryAt + 1)
          .split("&")
          .filter(Boolean)
          .map((pair) => `${pair.split("=")[0]}=${FILTERED}`)
          .join("&")
      : "";
  return `${base}${query}${hashAt >= 0 ? `#${FILTERED}` : ""}`;
}

export function scrubText(value: string): string {
  return scrubPath(value.replace(URL_IN_TEXT, (url) => scrubUrl(url)));
}

function scrubData(data: Record<string, unknown> | undefined): void {
  if (!data) return;
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== "string") continue;
    data[key] = /query|search/i.test(key) ? FILTERED : /url|target|from|to$/i.test(key) ? scrubUrl(value) : scrubText(value);
  }
}

export function scrubSentryEvent<T extends Event>(event: T): T {
  const request = event.request;
  if (request) {
    if (request.url) request.url = scrubUrl(request.url);
    if (request.query_string) request.query_string = FILTERED;
    delete request.cookies;
    delete request.data;
    if (request.headers) {
      for (const name of Object.keys(request.headers)) {
        const lower = name.toLowerCase();
        if (SENSITIVE_HEADERS.has(lower)) delete request.headers[name];
        else if (lower === "referer" || lower === "origin") request.headers[name] = scrubUrl(request.headers[name] ?? "");
      }
    }
  }

  if (event.user) event.user = event.user.id ? { id: event.user.id } : {};
  if (event.message) event.message = scrubText(event.message);
  if (event.transaction) event.transaction = scrubText(event.transaction);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = scrubText(exception.value);
  }
  for (const crumb of event.breadcrumbs ?? []) {
    if (crumb.message) crumb.message = scrubText(crumb.message);
    scrubData(crumb.data);
  }
  for (const span of event.spans ?? []) {
    if (span.description) span.description = scrubText(span.description);
    scrubData(span.data as Record<string, unknown> | undefined);
  }
  scrubData(event.contexts?.trace?.data as Record<string, unknown> | undefined);
  return event;
}

/** Performance tracing sample rate: default 10 %, override with an env value between 0 and 1. */
export function sentryTracesSampleRate(raw: string | undefined, fallback = 0.1): number {
  const value = raw === undefined || raw.trim() === "" ? Number.NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}
