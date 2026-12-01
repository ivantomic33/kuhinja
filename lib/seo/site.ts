/**
 * Public site origin and default SEO copy.
 * NEXT_PUBLIC_SITE_URL should be an absolute HTTP(S) origin without a trailing slash.
 * Missing or invalid values fall back to local dev — never throw.
 */

export { APP_NAME as SITE_NAME } from "../config/app";

/** Product blurb: ingredients, recipes, purchase prices, stock, shifts, portion cost. */
export const DEFAULT_DESCRIPTION =
  "TreuPlate prati sastojke, recepte, nabavne cene, zalihe i smene i računa trošak porcije.";

const FALLBACK_SITE_URL = "http://localhost:3000";
const DEPLOYED_SITE_URL = "https://kuhinja-forum13.vercel.app";

function parseOrigin(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;

  try {
    const normalized = raw.trim().replace(/\/+$/, "");
    const url = new URL(normalized);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (url.username || url.password || url.search || url.hash) {
      return null;
    }
    // Origin only — reject paths like https://example.com/app
    if (url.pathname !== "/" && url.pathname !== "") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/** Absolute configured origin used by request origin checks and local development. */
export function getSiteUrl(): string {
  return parseOrigin(process.env.NEXT_PUBLIC_SITE_URL) ?? FALLBACK_SITE_URL;
}

/** Public origin for crawler metadata and social cards on production builds. */
export function getSeoSiteUrl(): string {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return parseOrigin(process.env.NEXT_PUBLIC_SITE_URL)
    ?? parseOrigin(vercelDomain ? `https://${vercelDomain}` : undefined)
    ?? (process.env.NODE_ENV === "production" ? DEPLOYED_SITE_URL : FALLBACK_SITE_URL);
}

/** Absolute public origin without a trailing slash. */
export const SITE_URL = getSiteUrl();
