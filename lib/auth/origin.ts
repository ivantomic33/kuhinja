import { getSiteUrl } from "@/lib/config/env";

function isOwnDeploymentOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.host.toLowerCase();
  return [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .some((value) => !!value && value.trim().toLowerCase() === host);
}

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

  // Development/tests (LAN IP, test hosts) keep the request origin. In production
  // only this deployment's own Vercel URL (preview builds) may be echoed back;
  // arbitrary Host headers always fall back to NEXT_PUBLIC_SITE_URL.
  if (!requestOrigin) return publicOrigin;
  if (process.env.NODE_ENV !== "production") return requestOrigin;
  return isOwnDeploymentOrigin(requestOrigin) ? requestOrigin : publicOrigin;
}
