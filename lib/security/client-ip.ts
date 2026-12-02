import "server-only";

const IP_PATTERN = /^[0-9a-fA-F:.]{2,45}$/;

/**
 * Best-effort client IP for rate limiting.
 *
 * On Vercel `x-real-ip` is set by the edge and cannot be spoofed by the
 * client; the first `x-forwarded-for` hop is the fallback for other proxies.
 * Returns null when nothing usable is present (local dev, tests).
 */
export function clientIp(headers: Headers): string | null {
  const real = headers.get("x-real-ip")?.trim();
  if (real && IP_PATTERN.test(real)) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded && IP_PATTERN.test(forwarded)) return forwarded;
  return null;
}
