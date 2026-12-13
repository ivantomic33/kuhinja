"use client";

import Image from "next/image";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { SectionHeading } from "./SectionHeading";

/** Real app screens (cropped captures of the app on sample data). */
const SHOTS: Record<string, { src: string; width: number; height: number }> = {
  dashboard: { src: "/landing/showcase-dashboard.webp", width: 1144, height: 580 },
  recepti: { src: "/landing/showcase-recepti.webp", width: 1178, height: 598 },
  skladiste: { src: "/landing/showcase-skladiste.webp", width: 1178, height: 598 },
  smene: { src: "/landing/showcase-smene.webp", width: 1178, height: 598 },
  kalkulacija: { src: "/landing/showcase-kalkulacija.webp", width: 1180, height: 599 },
};

export function ProductShowcase() {
  const copy = sr.marketing.home;
  const tabs = copy.showcaseTabs;
  const baseId = useId();
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (index: number) => {
    setActive(index);
    tabRefs.current[index]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = tabs.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    select(next);
  };

  const current = tabs[active];

  return (
    <section aria-labelledby="showcase-title">
      <SectionHeading id="showcase-title" eyebrow={copy.showcaseEyebrow} title={copy.showcaseTitle} subtitle={copy.showcaseSubtitle} />

      <div className="mt-10 flex justify-center">
        <div
          role="tablist"
          aria-label={copy.showcaseTabsLabel}
          className="fr-glass flex max-w-full gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none]"
        >
          {tabs.map((tab, index) => {
            const selected = index === active;
            return (
              <button
                key={tab.id}
                ref={(node) => void (tabRefs.current[index] = node)}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(index)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "focus-ring min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors",
                  selected ? "bg-accent text-[#120800] shadow-[0_6px_20px_-6px_rgba(255,117,24,0.7)]" : "text-text-2 hover:text-text",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative mx-auto mt-8 max-w-5xl">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-[radial-gradient(ellipse_60%_50%_at_50%_30%,rgba(255,117,24,0.18),transparent_70%)]" />
        <div
          id={`${baseId}-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${current.id}`}
          className="overflow-hidden rounded-2xl border border-border-strong bg-[#0d0f13] shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)]"
        >
          <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-2.5">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
              <span className="size-2.5 rounded-full bg-white/15" />
            </span>
            <span className="mx-auto truncate rounded-md bg-black/30 px-3 py-1 text-xs text-text-2">
              foodrino.com{current.path}
            </span>
            <span className="hidden rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-medium text-accent sm:inline">
              {copy.demoBadge}
            </span>
          </div>
          <div className="relative aspect-[1178/598]">
            {tabs.map((tab, index) => {
              const shot = SHOTS[tab.id];
              const isActive = index === active;
              return shot ? (
                <Image
                  key={tab.id}
                  src={shot.src}
                  alt={isActive ? tab.alt : ""}
                  aria-hidden={!isActive || undefined}
                  width={shot.width}
                  height={shot.height}
                  unoptimized
                  loading="lazy"
                  data-active={isActive || undefined}
                  className="fr-shot absolute inset-0 size-full object-cover object-top"
                />
              ) : (
                // Neutral placeholder when a real screen is missing.
                <div key={tab.id} data-active={isActive || undefined} className="fr-shot absolute inset-0 grid place-items-center text-sm text-text-2">
                  {tab.label}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
