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

  return <JsonLd data={organization} />;
}
