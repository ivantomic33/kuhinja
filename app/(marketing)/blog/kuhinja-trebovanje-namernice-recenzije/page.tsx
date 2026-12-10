import type { Metadata } from "next";
import Link from "next/link";
import { primaryCtaClass, textLinkClass, trialHref } from "@/components/marketing/landing-links";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema } from "@/content/faq";
import { kuhinjaArticle as article } from "@/content/articles/kuhinja-trebovanje-namernice-recenzije";
import { faqFromBlocks, parseInline, parseMarkdown, plainText, type Block } from "@/lib/content/markdown";
import { publicPageMetadata } from "@/lib/seo/metadata";
import { SITE_NAME, getSeoSiteUrl } from "@/lib/seo/site";
import * as sr from "@/lib/i18n/sr";

// Hydration scripts need the request's CSP nonce, which only dynamic renders get.
export const dynamic = "force-dynamic";

const path = `/blog/${article.slug}`;
const blocks = parseMarkdown(article.body);
const h1 = blocks.find((b) => b.type === "heading" && b.level === 1);

const RELATED = [
  { href: "/kako-poceti", label: "Kako izračunati trošak porcije u 5 koraka" },
  { href: "/faq", label: "Česta pitanja o kalkulatoru troška porcije" },
  { href: "/premium", label: "Paketi i cene za restorane" },
] as const;

export const metadata: Metadata = {
  ...publicPageMetadata(article.metaTitle, article.metaDescription, path, [...article.keywords]),
  // The meta title already carries the keyword up front; skip the "| Foodrino" suffix to stay under 60 chars.
  title: { absolute: article.metaTitle },
};

function Rich({ text }: { text: string }) {
  return parseInline(text).map((part, i) =>
    part.bold ? (
      <strong key={i} className="font-semibold text-text">{part.text}</strong>
    ) : part.italic ? (
      <em key={i}>{part.text}</em>
    ) : (
      part.text
    ),
  );
}

function renderBlock(block: Block, i: number) {
  if (block.type === "list") {
    return (
      <ul key={i} className="list-disc space-y-2 pl-5 marker:text-accent">
        {block.items.map((item) => (
          <li key={item}><Rich text={item} /></li>
        ))}
      </ul>
    );
  }
  if (block.type === "paragraph") return <p key={i}><Rich text={block.text} /></p>;
  if (block.level === 1) {
    return (
      <h1 key={i} className="text-balance text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.1] tracking-tight text-text">
        {block.text}
      </h1>
    );
  }
  const Heading = block.level === 2 ? "h2" : "h3";
  return (
    <Heading
      key={i}
      id={block.id}
      className={
        block.level === 2
          ? "scroll-mt-28 pt-6 text-2xl font-semibold tracking-tight text-text"
          : "scroll-mt-28 pt-2 text-lg font-semibold text-text"
      }
    >
      {block.text}
    </Heading>
  );
}

export default function KuhinjaArticlePage() {
  const origin = getSeoSiteUrl();
  const url = new URL(path, origin).href;
  const firstParagraph = blocks.find((b) => b.type === "paragraph");

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: h1?.type === "heading" ? h1.text : article.metaTitle,
          description: firstParagraph?.type === "paragraph" ? plainText(firstParagraph.text) : article.metaDescription,
          datePublished: article.published,
          dateModified: article.published,
          inLanguage: "sr-Latn-RS",
          mainEntityOfPage: url,
          author: { "@type": "Organization", name: SITE_NAME, url: origin },
          publisher: { "@type": "Organization", name: SITE_NAME, url: origin },
        }}
      />
      <JsonLd data={faqPageSchema(faqFromBlocks(blocks, article.faqSection))} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Početna", item: new URL("/", origin).href },
            { "@type": "ListItem", position: 2, name: article.metaTitle, item: url },
          ],
        }}
      />
      <main className="page-gutter mx-auto w-full max-w-3xl pb-16 pt-10 lg:pt-16">
        <article className="space-y-4 text-base leading-relaxed text-text-2">
          <p className="text-sm text-muted">
            <time dateTime={article.published}>
              {new Date(`${article.published}T00:00:00Z`).toLocaleDateString("sr-Latn-RS", { timeZone: "UTC" })}
            </time>
          </p>
          {blocks.map(renderBlock)}
        </article>
        <aside className="mt-12 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <p className="text-lg font-semibold text-text">Normativi, magacin i trebovanje na jednom mestu</p>
          <p className="mt-2 text-sm text-muted">
            {SITE_NAME} računa trošak svakog jela iz normativa, vodi stanje magacina i trebovanje za kuhinju.
          </p>
          <Link href={trialHref} prefetch={false} className={`${primaryCtaClass} mt-5`}>
            {sr.premium.ctaTrial}
          </Link>
        </aside>
        <nav aria-labelledby="related-title" className="mt-8 text-sm">
          <h2 id="related-title" className="font-semibold text-text">Pročitaj i ovo</h2>
          <ul className="mt-2">
            {RELATED.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className={textLinkClass}>{label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </>
  );
}
