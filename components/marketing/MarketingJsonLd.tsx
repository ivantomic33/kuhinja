import { JsonLd } from "@/components/seo/JsonLd";
import icons from "@/lib/config/pwa-icons.json";
import { getSeoSiteUrl, SITE_NAME } from "@/lib/seo/site";

export function MarketingJsonLd() {
  const siteUrl = new URL("/", getSeoSiteUrl()).href;
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: siteUrl,
    logo: new URL(icons.png512, siteUrl).href,
  };
  // Google reads the site name in results from WebSite markup on the home page.
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: siteUrl,
    inLanguage: "sr-Latn",
  };

  return (
    <>
      <JsonLd data={organization} />
      <JsonLd data={website} />
    </>
  );
}
