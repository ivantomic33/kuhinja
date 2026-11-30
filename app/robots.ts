import type { MetadataRoute } from "next";
import { ROBOTS_DISALLOW } from "@/lib/auth/routes";
import { getSeoSiteUrl } from "@/lib/seo/site";

/**
 * /premium stays allowed: it is the public pricing page.
 * /premium/ blocks its children without blocking the public pricing page.
 */
export default function robots(): MetadataRoute.Robots {
  const base = getSeoSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          ...ROBOTS_DISALLOW,
          "/podesavanja",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/invite/",
          "/r/",
          "/checkout",
          "/welcome",
          "/~offline",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
