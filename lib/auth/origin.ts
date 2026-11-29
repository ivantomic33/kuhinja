import { getSiteUrl } from "@/lib/config/env";

/** Auth links must use the browser's origin so the PKCE cookie is available on return. */
export function authOrigin(headers: Headers, requestOrigin?: string): string {
  const publicOrigin = getSiteUrl();
  const publicHost = new URL(publicOrigin).host;
  const host = headers.get("host")?.toLowerCase();
  const forwardedHost = headers.get("x-forwarded-host")?.toLowerCase();

  if (host === publicHost || forwardedHost === publicHost) return publicOrigin;

  // Direct local development can run on a different port than the public site.
  if (host && (!forwardedHost || forwardedHost === host)
      && /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
    const secure = `https://${host}`;
    return requestOrigin === secure || headers.get("origin") === secure ? secure : `http://${host}`;
  }

  // Ignore external Origin/Host headers that differ from the configured site.
  return requestOrigin ?? publicOrigin;
}
