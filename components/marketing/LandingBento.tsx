import { Check, Globe, Monitor, Smartphone, Tablet, TrendingUp, WifiOff } from "lucide-react";
import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;
const b = copy.bento;

const cellClass =
  "bento-cell group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-strong bg-surface-2 p-5 transition-colors duration-200 hover:border-accent/45 motion-reduce:transition-none sm:p-6";
const eyebrowClass = "font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3";

/**
 * Bento of small, looping demos that show how the app behaves during service
 * (the module tickets in #funkcije show what it contains). Motion is pure CSS
 * and switches off under prefers-reduced-motion, leaving the end state.
 */
export function LandingBento() {
  return (
    <section aria-labelledby="bento-title">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
        <span aria-hidden="true" className="landing-ping size-2 rounded-full bg-accent" />
        {b.eyebrow}
      </p>
      <h2 id="bento-title" className="mt-2 max-w-2xl text-balance text-ui-2xl sm:text-ui-3xl">
        {b.title}
      </h2>

      <ul className="landing-stagger mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-[auto_auto]">
        {/* 1 — price change ripples into the portion cost */}
        <li className={`${cellClass} lg:col-span-2`}>
          <h3 className="text-ui-xl">{b.costTitle}</h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">{b.costBody}</p>
          <div aria-hidden="true" className="landing-ticket mt-auto rounded-t-lg border border-b-0 border-border-strong bg-surface px-4 pb-6 pt-4">
            <p className={`${eyebrowClass} flex justify-between`}>
              <span>{b.costIngredient} · 0,25 kg</span>
              <TrendingUp className="bento-cost-icon size-4 text-accent" />
            </p>
            <div className="landing-rule mt-3 grid grid-cols-2 gap-4 pt-3">
              <div>
                <p className="text-xs text-text-3">{b.costPriceLabel}</p>
                <p className="bento-swap mt-1 text-ui-xl font-semibold tabular-nums text-text">
                  <span className="bento-swap-a">600</span>
                  <span className="bento-swap-b">680</span>
                  <span className="ml-1 text-xs font-normal text-text-2">din/kg</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-text-3">{b.costPortionLabel}</p>
                <p className="bento-swap mt-1 text-ui-xl font-semibold tabular-nums text-accent">
                  <span className="bento-swap-a">150,00</span>
                  <span className="bento-swap-b">170,00</span>
                  <span className="ml-1 text-xs font-normal text-text-2">din</span>
                </p>
              </div>
            </div>
            <span className="bento-cost-bar mt-4 block h-1 rounded-full bg-accent/25">
              <span className="block h-full rounded-full bg-accent" />
            </span>
          </div>
        </li>

        {/* 2 — stock draining below its minimum */}
        <li className={`${cellClass} lg:row-span-2`}>
          <h3 className="text-ui-xl">{b.stockTitle}</h3>
          <p className="mt-2 text-sm leading-relaxed text-text-2">{b.stockBody}</p>
          <div aria-hidden="true" className="mt-6 flex grow items-end justify-center gap-6 pb-1 lg:mt-auto">
            <div className="bento-tank relative h-44 w-20 overflow-hidden rounded-lg border border-border-strong bg-surface">
              <span className="bento-tank-fill absolute inset-x-0 bottom-0 bg-accent/70" />
              <span className="absolute inset-x-0 bottom-[30%] border-t border-dashed border-danger-text" />
            </div>
            <div className="flex h-44 flex-col justify-between py-1">
              <p className={eyebrowClass}>{b.stockItem}</p>
              <p className="font-mono text-[11px] text-danger-text">— {b.stockMin} 3 kg</p>
              <p className="bento-low inline-flex w-fit items-center gap-1.5 rounded-full border border-danger-text/40 bg-danger-text/10 px-2.5 py-1 text-xs font-semibold text-danger-text">
                <span className="size-1.5 rounded-full bg-current" />
                {b.stockLow}
              </p>
            </div>
          </div>
        </li>

        {/* 3 — offline checklist entries queue and sync */}
        <li className={cellClass}>
          <h3 className="text-ui-xl">{copy.offlineTitle}</h3>
          <p className="mt-2 text-sm leading-relaxed text-text-2">{copy.offline[1]}</p>
          <div aria-hidden="true" className="mt-5 flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 text-text-2">
              <WifiOff className="size-4" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-text">✓ Mise en place</span>
            <span className="bento-sync relative h-6 w-24 shrink-0 text-xs font-semibold">
              <span className="bento-sync-a absolute inset-0 inline-flex items-center justify-end gap-1 text-text-3">{b.offlineQueued}…</span>
              <span className="bento-sync-b absolute inset-0 inline-flex items-center justify-end gap-1 text-accent">
                <Check className="size-3.5" /> {b.offlineSent}
              </span>
            </span>
          </div>
        </li>

        {/* 4 — runs in the browser on any device */}
        <li className={cellClass}>
          <h3 className="text-ui-xl">{b.browserTitle}</h3>
          <p className="mt-2 text-sm leading-relaxed text-text-2">{b.browserBody}</p>
          <div aria-hidden="true" className="mt-5 flex items-end justify-center gap-3 text-text-2">
            <Smartphone className="bento-device size-7" strokeWidth={1.5} />
            <Tablet className="bento-device size-9" strokeWidth={1.5} />
            <Monitor className="bento-device size-11" strokeWidth={1.5} />
            <Globe className="bento-device size-6 text-accent" strokeWidth={1.75} />
          </div>
        </li>
      </ul>
    </section>
  );
}
