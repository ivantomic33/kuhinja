// `preload` only makes the domain eligible for the browser preload list; it is
// added there by a manual submission (hstspreload.org), which also covers every
// subdomain and is slow to undo.
export const HSTS_HEADER = {
  key: "Strict-Transport-Security",
  value: "max-age=63072000; includeSubDomains; preload",
} as const;

// Features the app never uses are switched off for the page and every iframe.
// Not listed on purpose: clipboard-write (copy buttons), fullscreen, and
// payment (Paddle checkout may offer Apple Pay / Google Pay in its iframe).
export const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "usb=()",
  "serial=()",
  "hid=()",
  "bluetooth=()",
  "midi=()",
  "magnetometer=()",
  "gyroscope=()",
  "accelerometer=()",
  "display-capture=()",
  "browsing-topics=()",
].join(", ");

export const BASE_SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
] as const;

export function isProductionEnv(env = process.env.NODE_ENV): boolean {
  return env === "production";
}

/** Browser hardening headers. HSTS is production-only. */
export function getSecurityHeaders(production = isProductionEnv()) {
  return production
    ? [...BASE_SECURITY_HEADERS, HSTS_HEADER]
    : [...BASE_SECURITY_HEADERS];
}

export function applySecurityHeaders(
  headers: Headers,
  cspValue: string,
  production = isProductionEnv(),
): void {
  headers.set("Content-Security-Policy", cspValue);
  for (const { key, value } of getSecurityHeaders(production)) {
    headers.set(key, value);
  }
}
