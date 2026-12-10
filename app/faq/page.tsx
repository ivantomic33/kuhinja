import type { Metadata } from "next";
import { PublicLegalLayout } from "@/components/legal/PublicLegalLayout";
import { JsonLd } from "@/components/seo/JsonLd";
import { FAQ } from "@/components/ui/faq-tabs";
import { faqPageSchema, FAQ_CATEGORIES, FAQ_ITEMS } from "@/content/faq";
import * as sr from "@/lib/i18n/sr";
import { FAQ_VERSION } from "@/lib/legal/versions";
import { publicPageMetadata } from "@/lib/seo/metadata";

// The interactive FAQ needs hydration scripts with the request's CSP nonce.
export const dynamic = "force-dynamic";

export const metadata: Metadata = publicPageMetadata(
  sr.legal.faqMetaTitle, sr.legal.faqMetaDescription, FAQ_VERSION.path,
  ["Foodrino česta pitanja", "Foodrino paketi", "pomoć za restorane"],
);

const categories = Object.fromEntries(FAQ_CATEGORIES.map((category) => [category, category]));
const faqData = Object.fromEntries(
  FAQ_CATEGORIES.map((category) => [category, FAQ_ITEMS.filter((item) => item.category === category)]),
);

export default function FaqPage() {
  return (
    <PublicLegalLayout>
      <JsonLd data={faqPageSchema(FAQ_ITEMS)} />
      <FAQ
        headingAs="h1"
        title={FAQ_VERSION.title}
        subtitle={sr.legal.faqIntro}
        categories={categories}
        faqData={faqData}
      />
      <p className="text-center text-sm text-muted">
        {FAQ_VERSION.status === "nacrt" && (
          <span className="text-amber-200/90">{sr.legal.draftBadge} · </span>
        )}
        {sr.legal.versionLabel}: <span className="tabular-nums">{FAQ_VERSION.version}</span>
        {" · "}
        {sr.legal.lastUpdatedLabel}:{" "}
        <time dateTime={FAQ_VERSION.lastUpdated}>{FAQ_VERSION.lastUpdated}</time>
      </p>
    </PublicLegalLayout>
  );
}
