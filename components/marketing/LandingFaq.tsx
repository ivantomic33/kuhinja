import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { textLinkClass } from "./landing-links";

const faq = sr.marketing.landing.faq;
const copy = sr.marketing.landing;

export function LandingFaq() {
  return (
    <section aria-labelledby="faq-title" className="mx-auto w-full max-w-3xl">
      <h2
        id="faq-title"
        className="mb-6 text-center text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        {sr.marketing.faqTitle}
      </h2>
      <div className="flex flex-col gap-3">
        {faq.map((item) => (
          <details
            key={item.question}
            className="group rounded-xl border border-border bg-surface"
          >
            <summary className="focus-ring flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 text-base font-semibold text-text [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDown
                className="size-4 shrink-0 text-muted group-open:rotate-180 motion-safe:transition-transform"
                aria-hidden="true"
              />
            </summary>
            <p className="px-5 pb-4 text-sm leading-relaxed text-text-2">{item.answer}</p>
          </details>
        ))}
      </div>
      <Link href="/faq" className={`mt-3 ${textLinkClass}`}>
        {copy.faqLink}
      </Link>
    </section>
  );
}
