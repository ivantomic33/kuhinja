"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import {
  Calculator,
  ClipboardList,
  FileText,
  LayoutGrid,
  ListChecks,
  Package,
  ShoppingCart,
  Star,
  Thermometer,
  Trash2,
  Upload,
  Wheat,
} from "lucide-react";

export type ShowcaseModule = {
  title: string;
  body: string;
  screenshot: string | null;
  station: string;
  time: string;
};

const icons = [
  Calculator,
  Package,
  ListChecks,
  ShoppingCart,
  ClipboardList,
  FileText,
  Trash2,
  Wheat,
  Thermometer,
  Upload,
  LayoutGrid,
  Star,
] as const;

/**
 * Screenshots ship with padding and a glow around the browser frame: the frame
 * spans 1200×656 px starting at (40, 32) on a 1280×720 canvas. The wrapper has
 * the frame's aspect ratio and the image is offset so only the frame shows.
 */
const frameImageClass = "absolute left-[-3.3333%] top-[-4.878%] h-auto w-[106.6667%] max-w-none";

/**
 * Split panel for the landing modules: order tickets on the left, one screen
 * on the right that de-blurs into the selected module. Auto-advances while
 * visible (the progress bar's animationend moves to the next ticket), pauses
 * on hover or focus, and stops for good once the user picks a module. No
 * autoplay under reduced motion.
 */
export function ModulesShowcase({ modules }: { modules: readonly ShowcaseModule[] }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [visible, setVisible] = useState(false);
  const [held, setHeld] = useState(false);
  const total = String(modules.length).padStart(2, "0");

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    setAutoplay(true);
    let inView = false;
    const update = () => setVisible(inView && document.visibilityState === "visible");
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        update();
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const select = (index: number) => {
    setAutoplay(false);
    setActive(index);
  };

  const current = modules[active];

  return (
    <div
      ref={ref}
      data-autoplay={autoplay ? "" : undefined}
      data-paused={!visible || held ? "" : undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)] lg:items-start lg:gap-8"
    >
      {/* The pass: tickets hang from a steel rail. */}
      <div className="relative order-2 lg:order-1">
        <div aria-hidden="true" className="kitchen-rail mb-[-6px] h-3 rounded-full" />
        <ol className="landing-stagger flex flex-col gap-2 pt-1">
          {modules.map((module, index) => {
            const Icon = icons[index] ?? Calculator;
            const isActive = index === active;
            const number = String(index + 1).padStart(2, "0");
            const bodyId = `${id}-body-${index}`;
            return (
              <li key={module.title} className={isActive ? "kitchen-ticket relative" : "relative"}>
                {isActive ? (
                  <span aria-hidden="true" className="kitchen-clip absolute -top-2 left-8 z-10 h-4 w-10 rounded-sm" />
                ) : null}
                <div
                  className={`rounded-t-lg border transition-colors duration-300 motion-reduce:transition-none ${
                    isActive
                      ? "landing-ticket border-b-0 border-accent/45 bg-surface-2 pb-5"
                      : "rounded-b-lg border-transparent hover:border-border-strong hover:bg-surface-2/50"
                  }`}
                >
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isActive}
                      aria-controls={bodyId}
                      onClick={() => select(index)}
                      className="group flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-5"
                    >
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full border-2 transition-[color,background-color,border-color,rotate] duration-300 motion-reduce:transition-none ${
                          isActive
                            ? "rotate-[-8deg] border-accent/50 bg-accent/15 text-accent"
                            : "border-border-strong bg-surface text-text-3 group-hover:text-text-2"
                        }`}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 grow">
                        <span className="flex items-center justify-between gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">
                          <span className={isActive ? "text-accent" : undefined}>
                            Bon #{number}
                            <span className="text-text-3"> / {total}</span>
                          </span>
                          <span aria-hidden="true" className="tabular-nums">{module.time}</span>
                        </span>
                        <span className={`mt-0.5 block text-ui-lg font-semibold transition-colors ${isActive ? "text-text" : "text-text-2 group-hover:text-text"}`}>
                          {module.title}
                        </span>
                      </span>
                    </button>
                  </h3>
                  <div id={bodyId} data-open={isActive ? "" : undefined} className="fx-module-body">
                    <div className="min-h-0 overflow-hidden">
                      <div className="landing-rule mx-4 pt-3 sm:mx-5">
                        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-3">
                          Stanica: <span className="text-text-2">{module.station}</span>
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-text-2">{module.body}</p>
                        {index === 0 ? (
                          <p className="mt-3 inline-flex w-fit items-center gap-2 rounded-full border border-accent/35 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                            <span aria-hidden="true">★</span> Srce aplikacije
                          </p>
                        ) : null}
                        <div aria-hidden="true" className="mt-4 h-0.5 overflow-hidden rounded-full bg-border">
                          {isActive ? (
                            <div
                              key={`${active}-${autoplay}`}
                              className="fx-module-progress h-full rounded-full bg-accent"
                              onAnimationEnd={() => setActive((i) => (i + 1) % modules.length)}
                            />
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* One screen that follows the selected ticket. */}
      <figure className="order-1 lg:sticky lg:top-28 lg:order-2">
        <div className="fx-beam rounded-md shadow-mockup">
          <div className="relative aspect-[1200/656] w-full overflow-hidden rounded-md bg-surface">
            {modules.map((module, index) =>
              module.screenshot ? (
                <Image
                  key={module.screenshot}
                  src={`/landing/${module.screenshot}.webp`}
                  alt={index === active ? `Snimak ekrana Foodrino-a: ${module.title}` : ""}
                  aria-hidden={index === active ? undefined : true}
                  width={1280}
                  height={720}
                  sizes="(min-width: 1024px) 760px, 100vw"
                  loading="lazy"
                  unoptimized
                  data-active={index === active ? "" : undefined}
                  className={`fx-module-shot ${frameImageClass}`}
                />
              ) : null,
            )}
          </div>
        </div>
        <figcaption className="mt-3 flex items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.12em] text-text-3">
          <span>{current?.station}</span>
          <span className="tabular-nums" aria-hidden="true">
            {String(active + 1).padStart(2, "0")} / {total}
          </span>
        </figcaption>
      </figure>
    </div>
  );
}

