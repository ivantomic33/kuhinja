"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Carrot, Check, ChefHat, FileText, Snowflake } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import {
  AllergenScene,
  DeliveryScene,
  ImportScene,
  RequisitionScene,
  ReviewsScene,
  ScheduleScene,
  ShiftScene,
  StorageScene,
  WasteScene,
} from "./PageIntroMore";

type IntroKind =
  | "cloche" | "book" | "fridge" | "scale" | "printer"
  | "shift" | "schedule" | "reviews" | "requisition" | "delivery" | "storage" | "import" | "waste" | "allergens";

const INTROS: Record<string, IntroKind> = {
  "/dashboard": "cloche",
  "/recipes": "book",
  "/haccp": "fridge",
  "/ingredients": "scale",
  "/normativi": "printer",
  "/shift": "shift",
  // "/raspored" has no intro: the schedule opens immediately.
  "/recenzije": "reviews",
  "/trebovanje": "requisition",
  "/purchase-orders": "delivery",
  "/skladiste": "storage",
  "/uvoz": "import",
  "/otpad": "waste",
  "/allergens": "allergens",
};

/** How long each scene plays before it exits (ms). */
const HOLD: Record<IntroKind, number> = {
  cloche: 1050, book: 1250, fridge: 1450, scale: 1350, printer: 1500,
  shift: 1300, schedule: 1350, reviews: 1300, requisition: 1300, delivery: 1350, storage: 1350, import: 1350, waste: 1300, allergens: 1300,
};

const ease = [0.22, 1, 0.36, 1] as const;

/** True if this browser already saw the intro; marks it seen otherwise. */
function alreadySeen(kind: IntroKind): boolean {
  try {
    const key = `tp-intro:${kind}`;
    if (localStorage.getItem(key)) return true;
    localStorage.setItem(key, "1");
    return false;
  } catch {
    return true; // storage blocked: skip rather than replay on every visit
  }
}

/**
 * Themed entry animation for a few pages (cloche lift on Tabla, book opening on Recepti,
 * fridge door on Bezbednost, produce on a scale for Sastojci, a printed normativ). Plays once per browser; click or Esc skips it.
 */
export function PageIntro() {
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();
  const kind = pathname ? INTROS[pathname] : undefined;
  const [playing, setPlaying] = useState<IntroKind | null>(null);

  // Layout effect so a client-side navigation never paints the page before the overlay.
  useLayoutEffect(() => {
    if (!kind || reduced || alreadySeen(kind)) return;
    setPlaying(kind);
  }, [kind, reduced]);

  useEffect(() => {
    if (!playing) return;
    const stop = () => setPlaying(null);
    const timer = window.setTimeout(stop, HOLD[playing]);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [playing]);

  return (
    <AnimatePresence>
      {playing && playing === kind ? (
        <motion.div
          key={playing}
          aria-hidden="true"
          onClick={() => setPlaying(null)}
          exit={{ opacity: 0, transition: { delay: 0.35, duration: 0.07 } }}
          className="fixed inset-0 z-[35] cursor-pointer overflow-hidden lg:left-[var(--sidebar)]"
        >
          {SCENES[playing]}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- Tabla */

function ClocheScene() {
  return (
    <>
      <motion.div
        className="absolute inset-y-0 left-0 w-1/2 bg-background"
        exit={{ x: "-100%", transition: { duration: 0.385, ease } }}
      />
      <motion.div
        className="absolute inset-y-0 right-0 w-1/2 bg-background"
        exit={{ x: "100%", transition: { duration: 0.385, ease } }}
      />
      <motion.div
        className="absolute inset-0 flex items-center justify-center"
        exit={{ opacity: 0, scale: 1.08, transition: { duration: 0.21 } }}
      >
        <motion.div
          className="absolute h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(255,107,53,0.35),transparent_65%)]"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1.4, 1.15], opacity: [0, 0.9, 0.55] }}
          transition={{ delay: 0.385, duration: 0.63 }}
        />
        <div className="relative h-[150px] w-[200px]">
          <svg width="200" height="150" viewBox="0 0 200 150" className="absolute inset-0 overflow-visible">
            <defs>
              <linearGradient id="tp-dome" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#52525b" />
                <stop offset="1" stopColor="#1f1f23" />
              </linearGradient>
            </defs>
            {[70, 100, 130].map((x, i) => (
              <motion.path
                key={x}
                d={`M${x} 100 C ${x - 12} 80, ${x + 12} 62, ${x} 40`}
                fill="none"
                stroke="var(--text-3)"
                strokeWidth="3"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0, y: 10 }}
                animate={{ pathLength: 1, opacity: [0, 0.8, 0], y: -24 }}
                transition={{ delay: 0.455 + i * 0.084, duration: 0.665 }}
              />
            ))}
            <motion.ellipse
              cx="100"
              cy="124"
              rx="92"
              ry="9"
              fill="var(--surface-3)"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.28, ease }}
            />
            <motion.g
              initial={{ y: -30, opacity: 0 }}
              animate={{ y: [-30, 0, 0, -120], opacity: [0, 1, 1, 0], rotate: [0, 0, -5, -20] }}
              transition={{ duration: 0.91, times: [0, 0.25, 0.45, 1], ease: "easeInOut" }}
              style={{ originX: 0.1, originY: 1 }}
            >
              <path d="M20 120 A80 80 0 0 1 180 120 Z" fill="url(#tp-dome)" stroke="var(--border-strong)" />
              <path d="M48 98 A60 60 0 0 1 82 60" stroke="rgba(255,255,255,0.22)" strokeWidth="5" fill="none" strokeLinecap="round" />
              <rect x="14" y="116" width="172" height="6" rx="3" fill="#3f3f46" />
              <circle cx="100" cy="34" r="8" fill="var(--accent)" />
            </motion.g>
          </svg>
          <motion.div
            className="absolute inset-x-0 bottom-[30px] flex justify-center"
            initial={{ scale: 0, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ delay: 0.49, type: "spring", stiffness: 300, damping: 18 }}
          >
            <LogoMark size={44} />
          </motion.div>
        </div>
      </motion.div>
    </>
  );
}

/* -------------------------------------------------------------- Recepti */

function PageLines({ delay, widths }: { delay: number; widths: number[] }) {
  return (
    <div className="flex flex-col gap-3">
      {widths.map((w, i) => (
        <motion.span
          key={i}
          className={i === 0 ? "h-2.5 rounded-full bg-accent/70" : "h-1.5 rounded-full bg-text-3/35"}
          initial={{ width: 0 }}
          animate={{ width: `${w}%` }}
          transition={{ delay: delay + i * 0.049, duration: 0.245, ease }}
        />
      ))}
    </div>
  );
}

function BookScene() {
  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center bg-background"
      exit={{ opacity: 0, transition: { delay: 0.105, duration: 0.28 } }}
    >
      <motion.div
        style={{ perspective: 1400 }}
        exit={{ scale: 1.8, opacity: 0, transition: { duration: 0.35, ease } }}
      >
        <motion.div
          className="relative h-[260px] w-[400px]"
          style={{ transformStyle: "preserve-3d" }}
          initial={{ x: -100, y: 24, opacity: 0, rotateX: 22 }}
          animate={{ x: 0, y: 0, opacity: 1, rotateX: 10 }}
          transition={{
            x: { delay: 0.245, duration: 0.63, ease },
            y: { duration: 0.28, ease },
            opacity: { duration: 0.21 },
            rotateX: { duration: 0.84, ease },
          }}
        >
          {/* right page */}
          <div className="absolute inset-y-0 right-0 w-1/2 rounded-r-[12px] border border-border bg-gradient-to-r from-surface-3 via-surface-2 to-surface-2 p-6 shadow-mockup">
            <PageLines delay={0.665} widths={[55, 90, 80, 85, 60, 75, 40]} />
          </div>

          {/* cover: front face is the book cover, back face becomes the left page */}
          <motion.div
            className="absolute inset-y-0 right-0 w-1/2"
            style={{ transformStyle: "preserve-3d", transformOrigin: "left center" }}
            initial={{ rotateY: 0 }}
            animate={{ rotateY: -180 }}
            transition={{ delay: 0.245, duration: 0.63, ease: [0.65, 0, 0.35, 1] }}
          >
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-r-[12px] border border-accent-pressed bg-gradient-to-br from-accent-hover via-accent to-accent-pressed text-accent-ink shadow-[0_20px_60px_-20px_var(--accent)]"
              style={{ backfaceVisibility: "hidden" }}
            >
              <span className="absolute inset-y-0 left-2 w-px bg-black/15" />
              <ChefHat className="h-12 w-12" strokeWidth={1.5} />
              <span className="text-ui-lg font-semibold tracking-tight">Recepti</span>
            </div>
            <div
              className="absolute inset-0 rounded-l-[12px] border border-border bg-gradient-to-l from-surface-3 via-surface-2 to-surface-2 p-6"
              style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
            >
              <PageLines delay={0.595} widths={[45, 70, 85, 65, 80, 50]} />
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/* ----------------------------------------------------------- Bezbednost */

const STEEL = "linear-gradient(135deg,#4a4e57 0%,#2c2f35 40%,#3a3e46 62%,#25282d 100%)";
const HANDLE = "linear-gradient(90deg,#8b919a,#eef1f5 45%,#9aa0a8)";
const PRODUCE = ["bg-[#ff6b5a]", "bg-[#6cc070]", "bg-[#ff6b5a]", "bg-[#f5a142]", "bg-[#6cc070]"];
const FROST = [
  [14, 62], [30, 38], [48, 72], [64, 30], [80, 58], [22, 48], [58, 52], [40, 20], [86, 80], [10, 30],
] as const;

function Counter({ from, to, delay, duration, format }: {
  from: number;
  to: number;
  delay: number;
  duration: number;
  format: (v: number) => string;
}) {
  const value = useMotionValue(from);
  const text = useTransform(value, format);
  useEffect(() => {
    const controls = animate(value, to, { delay, duration, ease: "easeOut" });
    return () => controls.stop();
  }, [value, to, delay, duration]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

function Item({ i, className }: { i: number; className: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 6, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.42 + i * 0.035, duration: 0.25, ease }}
    />
  );
}

function FridgeInterior() {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-t-[16px] rounded-b-[6px] bg-[linear-gradient(180deg,#f2f8ff,#c9def3)] shadow-[inset_0_0_26px_rgba(20,50,90,0.45)]">
      <div className="absolute inset-x-8 top-1.5 h-1 rounded-full bg-white shadow-[0_0_18px_7px_rgba(205,232,255,0.95)]" />
      <div className="absolute inset-0 flex flex-col px-3 pt-5 pb-2">
        <div className="flex flex-1 items-end justify-center gap-2 border-b-[3px] border-white/80 pb-px">
          <div className="flex flex-col items-center">
            <Item i={0} className="h-2 w-3 rounded-t-[2px] bg-[#3b82c4]" />
            <Item i={0} className="h-12 w-6 rounded-t-[9px] rounded-b-[4px] border border-[#cfe0f2] bg-white" />
          </div>
          <div className="flex flex-col items-center">
            <Item i={1} className="h-1.5 w-7 rounded-t-[2px] bg-[#7d838c]" />
            <Item i={1} className="h-8 w-8 rounded-[5px] bg-[linear-gradient(180deg,#f7b267,#e8893c)]" />
          </div>
          <Item i={2} className="h-6 w-11 rounded-[5px] bg-[linear-gradient(180deg,#8fd3a8,#5fb07f)]" />
        </div>
        <div className="flex flex-1 items-end justify-center gap-2 border-b-[3px] border-white/80 pb-px">
          <div className="flex items-end gap-0.5 rounded-[4px] bg-[#e7d8bf] px-1 pt-1">
            {[0, 1, 2, 3].map((e) => (
              <Item key={e} i={3 + e} className="h-[18px] w-3.5 rounded-[50%] bg-[#fff6e6]" />
            ))}
          </div>
          <Item i={7} className="h-5 w-10 rounded-[3px_14px_3px_3px] bg-[linear-gradient(180deg,#ffe08a,#f5c044)]" />
        </div>
        <div className="mt-1.5 flex h-[30%] items-end justify-center gap-1 rounded-[6px] border border-white/70 bg-white/35 px-2 pb-1.5">
          {PRODUCE.map((c, k) => (
            <Item key={k} i={8 + k} className={`h-5 w-5 rounded-full ${c}`} />
          ))}
        </div>
      </div>
      {/* LED switching on as the doors unlatch */}
      <motion.div
        className="absolute inset-0 bg-[#0b1220]"
        initial={{ opacity: 0.9 }}
        animate={{ opacity: [0.9, 0.25, 0.6, 0] }}
        transition={{ delay: 0.3, duration: 0.35, times: [0, 0.35, 0.55, 1] }}
      />
    </div>
  );
}

function Door({ side }: { side: "left" | "right" }) {
  const left = side === "left";
  const corners = left ? "rounded-tl-[16px] rounded-bl-[6px]" : "rounded-tr-[16px] rounded-br-[6px]";
  return (
    <motion.div
      className={`absolute inset-y-0 w-1/2 ${left ? "left-0" : "right-0"}`}
      style={{ transformStyle: "preserve-3d", transformOrigin: left ? "left center" : "right center" }}
      initial={{ rotateY: 0 }}
      animate={{ rotateY: left ? [0, -5, -118] : [0, 5, 118] }}
      transition={{ delay: left ? 0.22 : 0.27, duration: 0.7, times: [0, 0.15, 1], ease: [0.6, 0, 0.3, 1] }}
    >
      <div
        className={`absolute inset-0 border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${corners}`}
        style={{ background: STEEL, backfaceVisibility: "hidden" }}
      >
        <div className="absolute inset-y-0 left-[18%] w-[22%] bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
        <div
          className={`absolute top-[26%] h-[42%] w-[6px] rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.5)] ${left ? "right-2.5" : "left-2.5"}`}
          style={{ background: HANDLE }}
        />
      </div>
      <div
        className={`absolute inset-0 border border-[#b9c7d6] bg-[linear-gradient(180deg,#e4edf6,#c8d6e5)] px-2 pt-6 ${corners}`}
        style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
      >
        {[0, 1].map((b) => (
          <div
            key={b}
            className="mb-10 flex h-7 items-end justify-center gap-1 rounded-b-[5px] border-x border-b border-white/80 bg-white/45 pb-0.5"
          >
            <span className="h-5 w-2.5 rounded-t-[4px] bg-[#7cb3e8]" />
            <span className="h-4 w-2.5 rounded-t-[4px] bg-[#f0a35e]" />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function FridgeScene() {
  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-background"
      exit={{ opacity: 0, filter: "blur(8px)", transition: { duration: 0.35 } }}
    >
      {/* cold light spilling out of the open fridge */}
      <motion.div
        className="absolute h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(160,205,255,0.32),transparent_62%)]"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.35, duration: 0.6, ease }}
      />

      <motion.div
        className="relative"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease }}
        exit={{ scale: 1.12, transition: { duration: 0.35 } }}
      >
        <div className="relative flex h-[350px] w-[232px] flex-col gap-1.5 rounded-[24px] border border-white/10 bg-[#17191d] p-1.5 shadow-[0_50px_90px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="relative flex-1" style={{ perspective: 760 }}>
            <FridgeInterior />
            <Door side="left" />
            <Door side="right" />
            {FROST.map(([l, t], i) => (
              <motion.span
                key={i}
                className="absolute h-1 w-1 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                style={{ left: `${l}%`, top: `${t}%` }}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.95, 0], y: -30, x: (l - 50) * 0.6 }}
                transition={{ delay: 0.45 + (i % 5) * 0.06, duration: 0.8, ease: "easeOut" }}
              />
            ))}
          </div>

          {/* freezer drawer with the HACCP display */}
          <div
            className="relative flex h-[96px] items-center justify-center rounded-t-[6px] rounded-b-[18px] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
            style={{ background: STEEL }}
          >
            <div
              className="absolute top-2.5 left-1/2 h-[6px] w-[58%] -translate-x-1/2 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.5)]"
              style={{ background: HANDLE }}
            />
            <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-white/10 bg-black/75 px-3 py-1.5 font-mono text-[15px] text-[var(--stock-blue)] shadow-[0_0_18px_-4px_var(--stock-blue)] [text-shadow:0_0_8px_var(--stock-blue)]">
              <Snowflake className="h-3.5 w-3.5" strokeWidth={2} />
              <Counter from={9} to={3} delay={0.3} duration={0.65} format={(v) => `${Math.round(v)}°C`} />
            </div>
          </div>
        </div>

        {/* mist rolling out over the floor */}
        {[-1, 0, 1].map((d) => (
          <motion.div
            key={d}
            className="absolute bottom-[96px] left-1/2 h-20 w-36 rounded-full bg-white/40 blur-2xl"
            initial={{ opacity: 0, x: "-50%", y: 0, scale: 0.5 }}
            animate={{ opacity: [0, 0.55, 0], x: `calc(-50% + ${d * 110}px)`, y: 70, scale: 1.4 }}
            transition={{ delay: 0.45 + Math.abs(d) * 0.06, duration: 0.9, ease: "easeOut" }}
          />
        ))}
        <div className="absolute -bottom-4 left-1/2 h-6 w-[300px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse,rgba(0,0,0,0.7),transparent_70%)]" />
      </motion.div>

      <motion.div
        className="relative flex items-center gap-2.5"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.25 }}
      >
        <span className="text-ui-sm font-medium text-text-2">Bezbednost hrane</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/15 px-2.5 py-0.5 text-[11px] font-medium text-success">
          <Check className="h-3 w-3" strokeWidth={2.5} />U normi
        </span>
      </motion.div>
    </motion.div>
  );
}

/* -------------------------------------------------------------- Sastojci */

const DROPS: { x: number; y: number; r: number; svg: ReactNode }[] = [
  {
    x: -62, y: -14, r: -18,
    svg: (
      <>
        <path d="M22 12 C12 22 10 34 22 42 C34 34 32 22 22 12Z" fill="#f08a2c" transform="rotate(35 22 27)" />
        <path d="M14 8 l4 7 M20 5 l1 9 M27 7 l-3 8" stroke="#4caf50" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  {
    x: -26, y: -20, r: 8,
    svg: (
      <>
        <circle cx="22" cy="25" r="16" fill="#e8483a" />
        <ellipse cx="16" cy="20" rx="5" ry="3" fill="#fff" opacity="0.35" />
        <path d="M22 9 l3 5 5-1-3 4 3 4-5-1-3 4-1-5-5-1 4-3-2-5 4 2z" fill="#3f9b48" />
      </>
    ),
  },
  {
    x: 10, y: -16, r: -10,
    svg: (
      <>
        <path d="M22 6 C30 14 36 22 34 30 C32 38 12 38 10 30 C8 22 14 14 22 6Z" fill="#a24d86" />
        <path d="M22 10 C20 20 20 30 22 37 M16 16 C14 24 15 31 17 36 M28 16 C30 24 29 31 27 36" stroke="#d58bbb" strokeWidth="1.2" fill="none" />
      </>
    ),
  },
  {
    x: 46, y: -12, r: 22,
    svg: (
      <>
        <ellipse cx="22" cy="24" rx="17" ry="12" fill="#f7d03c" />
        <path d="M4 24 l3 -2 v4z M40 24 l-3 -2 v4z" fill="#e7b928" />
        <ellipse cx="16" cy="20" rx="6" ry="2.5" fill="#fff" opacity="0.4" />
      </>
    ),
  },
  {
    x: 74, y: -6, r: -28,
    svg: (
      <>
        <path d="M8 36 C10 18 24 6 38 6 C38 22 26 36 8 36Z" fill="#55b35b" />
        <path d="M10 34 C18 26 26 18 34 10" stroke="#2f7d35" strokeWidth="1.6" fill="none" />
      </>
    ),
  },
  {
    x: -92, y: -12, r: 14,
    svg: (
      <>
        <path d="M22 8 C30 16 36 24 33 32 C30 39 14 39 11 32 C8 24 14 16 22 8Z" fill="#f4ecdb" />
        <path d="M22 10 C19 20 19 30 22 37 M15 18 C13 26 14 32 16 36 M29 18 C31 26 30 32 28 36" stroke="#d9cdb4" strokeWidth="1.2" fill="none" />
      </>
    ),
  },
];

function IngredientsScene() {
  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-background"
      exit={{ opacity: 0, filter: "blur(8px)", transition: { duration: 0.35 } }}
    >
      <motion.div
        className="absolute h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,107,53,0.22),transparent_62%)]"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2, duration: 0.6, ease }}
      />
      <motion.div
        className="relative mt-24 flex flex-col items-center"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease }}
        exit={{ scale: 1.1, transition: { duration: 0.35 } }}
      >
        {/* bowl: back rim, falling produce, front shell */}
        <motion.div
          className="relative h-[92px] w-[240px]"
          animate={{ y: [0, 0, 3, 0, 2, 0] }}
          transition={{ delay: 0.35, duration: 0.7, times: [0, 0.2, 0.35, 0.55, 0.75, 1] }}
        >
          <div className="absolute inset-x-0 top-0 h-7 rounded-[50%] bg-[#2a2c31]" />
          {DROPS.map((d, i) => (
            <motion.svg
              key={i}
              width="44"
              height="44"
              viewBox="0 0 44 44"
              className="absolute left-1/2 top-0 -ml-[22px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]"
              initial={{ x: d.x * 0.4, y: -320, rotate: d.r - 90, opacity: 0 }}
              animate={{ x: d.x, y: d.y, rotate: d.r, opacity: 1 }}
              transition={{
                delay: 0.15 + i * 0.07,
                type: "spring",
                stiffness: 320,
                damping: 17,
                opacity: { delay: 0.15 + i * 0.07, duration: 0.1 },
              }}
            >
              {d.svg}
            </motion.svg>
          ))}
          <svg width="240" height="92" viewBox="0 0 240 92" className="absolute inset-0">
            <defs>
              <linearGradient id="tp-bowl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f5f5f4" />
                <stop offset="1" stopColor="#b9bcc2" />
              </linearGradient>
            </defs>
            <path d="M2 14 A118 14 0 0 0 238 14 C232 62 186 90 120 90 C54 90 8 62 2 14Z" fill="url(#tp-bowl)" />
            <path d="M22 32 C34 58 62 74 96 80" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.6" />
          </svg>
        </motion.div>

        {/* scale */}
        <div className="relative -mt-1 flex h-[70px] w-[300px] flex-col items-center rounded-[18px] border border-white/10 bg-[linear-gradient(135deg,#43474f,#2a2d33_45%,#363a41)] pt-1.5 shadow-[0_40px_70px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="h-1.5 w-[86%] rounded-full bg-black/30" />
          <div className="mt-2.5 flex items-center gap-2 rounded-[8px] border border-white/10 bg-black/80 px-3 py-1 font-mono text-[16px] text-accent shadow-[0_0_18px_-4px_var(--accent)] [text-shadow:0_0_8px_var(--accent)]">
            <Counter from={0} to={1.25} delay={0.25} duration={0.75} format={(v) => `${v.toFixed(3).replace(".", ",")} kg`} />
          </div>
        </div>
        <div className="mt-2 h-5 w-[320px] rounded-[50%] bg-[radial-gradient(ellipse,rgba(0,0,0,0.7),transparent_70%)]" />
      </motion.div>

      <motion.div
        className="relative flex items-center gap-2.5"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.25 }}
      >
        <span className="text-ui-sm font-medium text-text-2">Sastojci</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-[11px] font-medium text-accent">
          <Carrot className="h-3 w-3" strokeWidth={2.5} />
          Sveže izmereno
        </span>
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------- Normativi */

const NORM_ROWS = [
  { name: 62, qty: "0,180 kg" },
  { name: 48, qty: "0,045 l" },
  { name: 70, qty: "0,020 kg" },
  { name: 40, qty: "0,012 kg" },
  { name: 56, qty: "0,250 kg" },
];

function NormativiScene() {
  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center bg-background"
      exit={{ opacity: 0, y: -20, filter: "blur(8px)", transition: { duration: 0.35 } }}
    >
      <motion.div
        className="absolute h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,107,53,0.18),transparent_62%)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      />
      <motion.div
        className="relative flex flex-col items-center"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease }}
        exit={{ scale: 1.08, transition: { duration: 0.35 } }}
      >
        {/* printer */}
        <div className="relative z-10 flex h-[64px] w-[300px] items-start justify-between rounded-[18px] border border-white/10 bg-[linear-gradient(135deg,#43474f,#2a2d33_45%,#363a41)] px-5 pt-4 shadow-[0_24px_50px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="flex gap-1.5">
            <motion.span
              className="h-2 w-2 rounded-full bg-success shadow-[0_0_8px_var(--color-success)]"
              animate={{ opacity: [1, 0.3, 1, 0.3, 1] }}
              transition={{ duration: 0.9 }}
            />
            <span className="h-2 w-2 rounded-full bg-white/15" />
          </div>
          <FileText className="h-4 w-4 text-text-3" />
          <div className="absolute inset-x-6 bottom-3 h-1.5 rounded-full bg-black shadow-[0_0_10px_rgba(255,107,53,0.6),inset_0_0_0_1px_rgba(255,107,53,0.5)]" />
        </div>

        {/* paper feeding out of the slot */}
        <div className="relative -mt-3 h-[318px] w-[236px] overflow-hidden">
          <motion.div
            className="absolute inset-x-0 top-0 h-[310px] rounded-b-[6px] bg-[linear-gradient(180deg,#e6e2d8,#f6f3ec_14%,#f6f3ec)] px-5 pt-6 text-[#2a2a2e] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.8)]"
            initial={{ y: "-100%" }}
            animate={{ y: ["-100%", "-55%", "-50%", "-8%", "0%"] }}
            transition={{ delay: 0.15, duration: 0.75, times: [0, 0.4, 0.5, 0.9, 1], ease: "linear" }}
          >
            <div className="flex items-baseline justify-between border-b border-[#2a2a2e]/20 pb-2">
              <span className="text-[13px] font-bold tracking-[0.18em]">NORMATIV</span>
              <span className="font-mono text-[10px] text-[#2a2a2e]/50">br. 042</span>
            </div>
            <div className="mt-3 flex flex-col gap-2.5">
              {NORM_ROWS.map((row, i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <span className="h-1.5 rounded-full bg-[#2a2a2e]/25" style={{ width: `${row.name}%` }} />
                  <span className="font-mono text-[10.5px] text-[#2a2a2e]/80">{row.qty}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-dashed border-[#2a2a2e]/30 pt-2.5">
              <span className="text-[11px] font-semibold">Ukupno</span>
              <span className="font-mono text-[12px] font-bold">
                <Counter from={0} to={312.4} delay={0.6} duration={0.5} format={(v) => `${v.toFixed(2).replace(".", ",")} din`} />
              </span>
            </div>

            {/* stamp */}
            <motion.div
              className="absolute right-5 bottom-3 flex h-[68px] w-[68px] flex-col items-center justify-center rounded-full border-[3px] border-accent text-accent"
              initial={{ opacity: 0, scale: 2.4, rotate: -30 }}
              animate={{ opacity: 0.9, scale: 1, rotate: -14 }}
              transition={{ delay: 0.95, type: "spring", stiffness: 520, damping: 22 }}
            >
              <span className="absolute inset-1 rounded-full border border-accent/60" />
              <Check className="h-5 w-5" strokeWidth={3} />
              <span className="text-[8.5px] font-black tracking-[0.12em]">ODOBRENO</span>
            </motion.div>
          </motion.div>
        </div>
      </motion.div>

      <motion.span
        className="relative mt-4 text-ui-sm font-medium text-text-2"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.25 }}
      >
        Normativi za knjigovođu
      </motion.span>
    </motion.div>
  );
}

const SCENES: Record<IntroKind, ReactNode> = {
  cloche: <ClocheScene />,
  book: <BookScene />,
  fridge: <FridgeScene />,
  scale: <IngredientsScene />,
  printer: <NormativiScene />,
  shift: <ShiftScene />,
  schedule: <ScheduleScene />,
  reviews: <ReviewsScene />,
  requisition: <RequisitionScene />,
  delivery: <DeliveryScene />,
  storage: <StorageScene />,
  import: <ImportScene />,
  waste: <WasteScene />,
  allergens: <AllergenScene />,
};
