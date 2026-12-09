import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import { getPaddleConfig } from "./lib/paddle/config";
import { getSiteUrl } from "./lib/config/env";
import icons from "./lib/config/pwa-icons.json";
import { getSecurityHeaders } from "./lib/security/headers";

const iconUrls = Object.values(icons);
const offlineEntrypoints = ["main-app", "app/layout", "app/~offline/page"];
// Do not add "premium": /premium is the public pricing page. :path* is optional
// in Next header matchers, so /premium/:path* would noindex that page too.
const privatePrefixes = ["dashboard", "settings", "ingredients", "recipes", "scaler", "shift", "trebovanje", "skladiste", "raspored", "otpad", "purchase-orders", "premium/upravljanje", "premium/ponuda", "uvoz", "normativi", "podrska", "allergens", "notifications"];
const PRIVATE_NO_STORE = "private, no-store, no-cache, max-age=0, must-revalidate";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  experimental: {
    // Tree-shake icon/motion entry points instead of pulling full packages.
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  // Silence OpenTelemetry/Sentry "import-in-the-middle" warnings
  // exceljs → unzipper 0.12 has an optional require("@aws-sdk/client-s3") webpack can't resolve; load it from node_modules.
  serverExternalPackages: ["@opentelemetry/instrumentation", "exceljs"],
  async redirects() {
    return [
      { source: "/podesavanja", destination: "/settings", permanent: false },
      { source: "/uvoz-kase", destination: "/uvoz", permanent: false },
      // Redesign §8: Skaliranje lives inside Recepti (scale icon → /scaler/[id]).
      { source: "/scaler", destination: "/recipes", permanent: false },
      { source: "/settings/billing", destination: "/settings/paket", permanent: false },
      // Legacy English legal URLs: the Serbian routes are canonical (301, not the default 308).
      { source: "/terms", destination: "/pravila-koriscenja", statusCode: 301 },
      { source: "/privacy", destination: "/privatnost", statusCode: 301 },
    ];
  },
  async headers() {
    const baseline = getSecurityHeaders().map(({ key, value }) => ({ key, value }));
    return [
      // Matcher-skipped files (sw.js, icons, _next/static) never see middleware.
      // CSP stays there — it needs a per-request nonce. These headers do not.
      {
        source: "/:path*",
        headers: baseline,
      },
      ...[...privatePrefixes, "r"].map((prefix) => ({
        source: `/${prefix}/:path*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      ...iconUrls.map((source) => ({
        source,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      })),
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      // Authenticated app shells must never be stored by browsers or shared CDNs.
      // `:path*` also matches the bare prefix (/dashboard). Generated from
      // privatePrefixes so a new private section cannot miss it. Never add
      // "premium" itself — the public pricing page must stay cacheable.
      ...privatePrefixes.map((prefix) => ({
        source: `/${prefix}/:path*`,
        headers: [{ key: "Cache-Control", value: PRIVATE_NO_STORE }],
      })),
    ];
  },
};

// @serwist/next only supports Webpack and always attaches a webpack hook.
// `next dev --turbopack` warns when that hook exists without a turbopack
// config. The service worker is unused in development, so skip the wrapper
// there. Production `next build` still uses Webpack and generates it.
export default async function config(phase: string): Promise<NextConfig> {
  const productionBuild = phase === PHASE_PRODUCTION_BUILD;
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) getPaddleConfig();
  if (productionBuild) getSiteUrl();
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...nextConfig,
      // Keep redirects on the actual loopback host so auth cookies survive.
      skipMiddlewareUrlNormalize: true,
      experimental: {
        ...nextConfig.experimental,
        // Allow Server Actions from local dev plus one exact tunnel host
        // (DEV_TUNNEL_HOST, e.g. abc123-3000.euw.devtunnels.ms) — never a wildcard.
        serverActions: {
          allowedOrigins: [
            "localhost:3000",
            "127.0.0.1:3000",
            ...(process.env.DEV_TUNNEL_HOST ? [process.env.DEV_TUNNEL_HOST.trim()] : []),
          ],
        },
      },
    };
  }

  let buildId: string;
  const serwistConfig = withSerwistInit({
    swSrc: "app/sw.ts",
    swDest: "public/sw.js",
    disable: false,
    // IMPORTANT: keep false. cacheOnNavigation would store authenticated HTML
    // navigations (next/link) in Cache Storage. Kitchen tablets are shared, so
    // the next user must never receive user A's shell from the SW cache.
    // Offline for signed-in pages is handled via IndexedDB domain cache + the
    // /~offline document fallback — not by caching app HTML.
    cacheOnNavigation: false,
    reloadOnOnline: false,
    register: true,
    globPublicPatterns: ["manifest.json", ...iconUrls.map((url) => url.slice(1))],
    exclude: [
      ({ asset, compilation }) =>
        // Next marks the Inter subsets preloaded by the root layout with .p.
        !/^static\/media\/[^/]+\.p\.woff2$/.test(asset.name) &&
        !offlineEntrypoints.some((name) => compilation.entrypoints.get(name)?.getFiles().includes(asset.name)),
    ],
    manifestTransforms: [
      (entries) => ({
        manifest: [...entries, { url: "/~offline", revision: buildId, size: 0 }],
        warnings: [],
      }),
    ],
  })({
    ...nextConfig,
    webpack(config, options) {
      buildId = options.buildId;
      // The sr dictionary is pure data: let webpack skip the barrel so each page bundles only its sections.
      config.module.rules.push({ test: /[\\/]lib[\\/]i18n[\\/]sr(\.ts$|[\\/])/, sideEffects: false });
      return config;
    },
  });
  if (!productionBuild || process.env.ANALYZE !== "true") return serwistConfig;

  const { default: bundleAnalyzer } = await import("@next/bundle-analyzer");
  return bundleAnalyzer({ analyzerMode: "json", openAnalyzer: false })(serwistConfig);
}
