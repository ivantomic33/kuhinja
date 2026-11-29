/**
 * Strict Origin check for mutating browser endpoints.
 * For routes where Next substitutes its internal hostname, use the HTTP Host
 * supplied by the browser or preserved by the reverse proxy.
 */
export function assertSameOrigin(request: Request, {
  useHostHeader = false,
  publicOrigin,
}: { useHostHeader?: boolean; publicOrigin?: string } = {}): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(request.url);
    const host = useHostHeader ? request.headers.get("host") : null;
    if (origin === (host ? `${url.protocol}//${host.toLowerCase()}` : url.origin)) return true;

    // A tunnel can forward the public host while rewriting Host and Origin.
    // Require the exact configured HTTPS host before accepting that rewrite.
    const forwardedHost = request.headers.get("x-forwarded-host")?.toLowerCase();
    const configured = publicOrigin?.trim().replace(/\/+$/, "");
    const fetchSite = request.headers.get("sec-fetch-site");
    if (!forwardedHost || configured !== `https://${forwardedHost}`) return false;
    if (fetchSite !== null && fetchSite !== "same-origin") return false;
    if (origin === configured) return true;

    return fetchSite === "same-origin"
      && url.protocol === "https:"
      && !!host && /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
      && origin === `http://${host.toLowerCase()}`;
  } catch {
    return false;
  }
}

/** Verify browser mutations on the direct app or its configured HTTPS proxy. */
export function assertAppOrigin(request: Request): boolean {
  return assertSameOrigin(request, { useHostHeader: true, publicOrigin: process.env.NEXT_PUBLIC_SITE_URL });
}
