import "server-only";

const IP_PATTERN = /^[0-9a-fA-F:.]{2,45}$/;

/**
 * Client IP for rate limiting, read only from a header a trusted proxy sets.
 *
 * On Vercel the edge overwrites `x-real-ip`, so the client cannot spoof it.
 * Other hosts must opt in with TRUSTED_IP_HEADER (a header their proxy always
 * overwrites); raw `x-forwarded-for` hops are never trusted by default.
 * Returns null when no trusted header is usable (local dev, tests).
 */
export function clientIp(headers: Headers): string | null {
  const header = process.env.VERCEL ? "x-real-ip" : process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (!header) return null;
  // Right-most hop: the one the trusted proxy appended, if it appends instead of overwriting.
  const value = headers.get(header)?.split(",").at(-1)?.trim();
  return value && IP_PATTERN.test(value) ? value : null;
}
