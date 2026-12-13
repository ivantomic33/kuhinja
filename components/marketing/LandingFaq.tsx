"use client";

import Link from "next/link";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { LazyDomMotion } from "@/components/ui/LazyDomMotion";
import type { FaqItem } from "@/content/faq";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { textLinkClass } from "./landing-links";

export function LandingFaq({ items }: { items: readonly FaqItem[] }) {
  const baseId = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const transition = { duration: reduced ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] as const };

  function triggerId(id: string) {
    return `${baseId}-trigger-${id}`;
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowDown": next = (index + 1) % items.length; break;
      case "ArrowUp": next = (index + items.length - 1) % items.length; break;
      case "Home": next = 0; break;
      case "End": next = items.length - 1; break;
      default: return;
    }
    event.preventDefault();
    document.getElementById(triggerId(items[next].id))?.focus();
  }

  return (
    <LazyDomMotion>
      <section aria-labelledby="faq-heading" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-x-12">
        <div>
          <span className="fr-eyebrow">{sr.marketing.home.faqEyebrow}</span>
          <h2 id="faq-heading" className="fr-h2 mt-5">
            {sr.marketing.faqTitle}
          </h2>
        </div>
        <div className="min-w-0">
          <div className="flex flex-col gap-3">
            {items.map(({ id, question, answer }, index) => {
              const isOpen = openId === id;
              const buttonId = triggerId(id);
              const panelId = `${baseId}-panel-${id}`;

              return (
                <article
                  key={id}
                  className={cn(
                    "rounded-2xl border transition-colors duration-300",
                    isOpen ? "border-accent/40 bg-surface-2 shadow-[0_0_0_1px_rgba(255,117,24,0.12),0_18px_48px_-24px_rgba(255,117,24,0.35)]" : "border-border bg-surface hover:border-border-strong",
                  )}
                >
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenId((current) => current === id ? null : id)}
                      onKeyDown={(event) => moveFocus(event, index)}
                      className="focus-ring flex min-h-[var(--tap)] w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-ui-base font-semibold text-text"
                    >
                      {question}
                      <m.span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-white/5 text-accent"
                        initial={false}
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={transition}
                      >
                        <ChevronDown className="size-4" />
                      </m.span>
                    </button>
                  </h3>
                  <div id={panelId} role="region" aria-labelledby={buttonId} aria-hidden={!isOpen}>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <m.div
                          key={id}
                          className="overflow-hidden"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={transition}
                        >
                          <div className="px-5 pb-5 text-ui-base leading-relaxed text-text-2">{answer}</div>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                </article>
              );
            })}
          </div>
          <Link href="/faq" className={`mt-4 ${textLinkClass}`}>
            {sr.marketing.landing.faqLink}
          </Link>
        </div>
      </section>
    </LazyDomMotion>
  );
}
