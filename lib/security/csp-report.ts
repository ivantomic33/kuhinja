import { scrubUrl } from "./sentry-scrub";

/**
 * CSP violation reports (security audit #18). Browsers POST them without
 * credentials, so the endpoint is public: keep only a few scrubbed fields,
 * cap the body size and the log rate, and never store raw report bodies.
 */

export const CSP_REPORT_MAX_BYTES = 16 * 1024;
const MAX_FIELD = 200;
const MAX_REPORTS_PER_BODY = 10;
const LOG_LIMIT_PER_MINUTE = 60;

export type CspViolation = {
  directive: string | null;
  blocked: string | null;
  document: string | null;
  source: string | null;
  line: number | null;
  disposition: string | null;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_FIELD) : null;
}

/** Blocked resources are reduced to their origin; keywords ("inline", "eval") stay. */
function blockedSource(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  if (/^[a-z-]+$/i.test(raw)) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "wss:" ? url.origin : `${url.protocol}`;
  } catch {
    return "[invalid]";
  }
}

function pageUrl(value: unknown): string | null {
  const raw = text(value);
  return raw ? scrubUrl(raw).slice(0, MAX_FIELD) : null;
}

function violation(body: Record<string, unknown>, legacy: boolean): CspViolation {
  const line = legacy ? body["line-number"] : body.lineNumber;
  return {
    directive: text(legacy ? (body["effective-directive"] ?? body["violated-directive"]) : body.effectiveDirective),
    blocked: blockedSource(legacy ? body["blocked-uri"] : body.blockedURL),
    document: pageUrl(legacy ? body["document-uri"] : body.documentURL),
    source: pageUrl(legacy ? body["source-file"] : body.sourceFile),
    line: typeof line === "number" && Number.isFinite(line) ? Math.trunc(line) : null,
    disposition: text(body.disposition),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parse `application/csp-report` (report-uri) and `application/reports+json` (Reporting API) bodies. */
export function parseCspReports(raw: string): CspViolation[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (isRecord(parsed) && isRecord(parsed["csp-report"])) {
    return [violation(parsed["csp-report"], true)];
  }
  if (Array.isArray(parsed)) {
    return parsed
      .filter((item): item is Record<string, unknown> => isRecord(item) && item.type === "csp-violation" && isRecord(item.body))
      .slice(0, MAX_REPORTS_PER_BODY)
      .map((item) => violation(item.body as Record<string, unknown>, false));
  }
  return [];
}

let windowStart = 0;
let windowCount = 0;

/** Per-instance log throttle so a flood of reports cannot flood the logs. */
export function allowCspLog(now = Date.now()): boolean {
  if (now - windowStart >= 60_000) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  return windowCount <= LOG_LIMIT_PER_MINUTE;
}

export function resetCspLogThrottle(): void {
  windowStart = 0;
  windowCount = 0;
}
