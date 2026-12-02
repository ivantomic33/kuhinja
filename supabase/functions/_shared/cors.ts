// CORS for browser-callable Edge Functions.
// Only origins listed in ALLOWED_ORIGINS (comma separated) or SITE_URL get an
// Access-Control-Allow-Origin header; every other site is refused. Unset → no
// browser origin is allowed (server-to-server calls without Origin still work).
// CORS_ALLOW_LOCALHOST=true additionally allows the local Next.js dev server.

type GetEnv = (key: string) => string | undefined;

const LOCALHOST_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];

function toOrigin(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

function denoEnv(key: string): string | undefined {
  const deno = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno;
  return deno?.env.get(key);
}

export function allowedOrigins(getEnv: GetEnv = denoEnv): Set<string> {
  const origins = new Set<string>();
  for (const value of `${getEnv("ALLOWED_ORIGINS") ?? ""},${getEnv("SITE_URL") ?? ""}`.split(",")) {
    const origin = toOrigin(value);
    if (origin) origins.add(origin);
  }
  if (getEnv("CORS_ALLOW_LOCALHOST") === "true") {
    for (const origin of LOCALHOST_ORIGINS) origins.add(origin);
  }
  return origins;
}

export function corsHeaders(origin: string | null, allowHeaders: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": allowHeaders,
    Vary: "Origin",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

/** Wrap a handler: answer preflights and echo the caller's origin only when it is allowlisted. */
export function withCors(
  allowHeaders: string,
  handler: (req: Request) => Promise<Response>,
  getEnv: GetEnv = denoEnv,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const requestOrigin = req.headers.get("Origin");
    const origin = requestOrigin && allowedOrigins(getEnv).has(requestOrigin) ? requestOrigin : null;
    const headers = corsHeaders(origin, allowHeaders);

    if (req.method === "OPTIONS") {
      return new Response(null, { status: origin ? 204 : 403, headers });
    }

    const response = await handler(req);
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    return response;
  };
}
