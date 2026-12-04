"use client";

import { motion } from "framer-motion";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  Egg,
  FileSpreadsheet,
  Fish,
  Inbox,
  Milk,
  Nut,
  Package,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  Upload,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { Counter, PANEL, PAPER, Stage, ease } from "./PageIntroKit";

const ACCENT = "#FF6B35";
const GOLD = "#FFC53D";

/* ----------------------------------------------------------------- Smena */

const TASKS = [70, 54, 82, 62];

export function ShiftScene() {
  return (
    <Stage label="Smena" pill={{ icon: ClipboardCheck, text: "Spremno za smenu", tone: "success" }}>
      <motion.div
        className="relative"
        initial={{ rotate: -5 }}
        animate={{ rotate: 0 }}
        transition={{ duration: 0.5, ease }}
      >
        <div className={`relative h-[300px] w-[232px] p-3 pt-6 ${PANEL}`}>
          <div className="absolute -top-3 left-1/2 z-10 h-8 w-24 -translate-x-1/2 rounded-[8px] border border-white/30 bg-[linear-gradient(180deg,#e2e5ea,#8e949c)] shadow-[0_4px_10px_rgba(0,0,0,0.5)]" />
          <div className={`h-full rounded-[8px] px-4 pt-6 ${PAPER}`}>
            <div className="flex items-baseline justify-between border-b border-[#2a2a2e]/20 pb-2">
              <span className="text-[12px] font-bold tracking-[0.16em]">SMENA</span>
              <span className="font-mono text-[10px] text-[#2a2a2e]/50">07:00</span>
            </div>
            <div className="mt-5 flex flex-col gap-[18px]">
              {TASKS.map((w, i) => (
                <div key={i} className="flex items-center gap-3">
                  <motion.span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border-2"
                    initial={{ backgroundColor: "rgba(255,107,53,0)", borderColor: "rgba(42,42,46,0.35)" }}
                    animate={{ backgroundColor: ACCENT, borderColor: ACCENT, scale: [1, 1.2, 1] }}
                    transition={{ delay: 0.35 + i * 0.13, duration: 0.2 }}
                  >
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5">
                      <motion.path
                        d="M3 8.5 L6.5 12 L13 4.5"
                        fill="none"
                        stroke="#fff"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ delay: 0.42 + i * 0.13, duration: 0.18 }}
                      />
                    </svg>
                  </motion.span>
                  <span className="h-1.5 rounded-full bg-[#2a2a2e]/25" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* clock */}
        <motion.div
          className="absolute -top-6 -right-8 flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-[#1b1d21] shadow-[0_10px_24px_rgba(0,0,0,0.6)]"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 400, damping: 18 }}
        >
          <span className="absolute inset-1.5 rounded-full border-2 border-accent/70" />
          <span className="absolute h-[18px] w-[3px] origin-bottom -translate-y-[9px] rounded-full bg-text" />
          <motion.span
            className="absolute h-[22px] w-[2px] origin-bottom -translate-y-[11px] rounded-full bg-accent"
            initial={{ rotate: 0 }}
            animate={{ rotate: 360 }}
            transition={{ delay: 0.25, duration: 0.9, ease: "easeInOut" }}
          />
          <span className="absolute h-2 w-2 rounded-full bg-accent" />
        </motion.div>
      </motion.div>
    </Stage>
  );
}

/* -------------------------------------------------------------- Raspored */

const DAYS = ["P", "U", "S", "Č", "P", "S", "N"];
const BLOCKS: [col: number, row: number, tone: string][] = [
  [0, 0, "bg-accent"], [1, 0, "bg-accent"], [3, 0, "bg-stock-blue"], [4, 0, "bg-accent"],
  [0, 1, "bg-stock-blue"], [2, 1, "bg-success"], [3, 1, "bg-success"], [5, 1, "bg-accent"], [6, 1, "bg-accent"],
  [1, 2, "bg-success"], [2, 2, "bg-stock-blue"], [4, 2, "bg-stock-blue"], [5, 2, "bg-success"],
];

export function ScheduleScene() {
  return (
    <Stage label="Raspored" pill={{ icon: CalendarCheck, text: "Nedelja popunjena", tone: "accent" }}>
      <div className={`relative w-[320px] overflow-visible p-0 ${PANEL}`}>
        <div className="relative flex h-12 items-center justify-center rounded-t-[18px] bg-[linear-gradient(180deg,#ff8a5c,#ff6b35)]">
          {[-1, 1].map((s) => (
            <span
              key={s}
              className="absolute -top-2.5 h-6 w-2.5 rounded-full border border-white/40 bg-[linear-gradient(90deg,#9aa0a8,#eef1f5,#9aa0a8)]"
              style={{ left: `calc(50% + ${s * 70}px)` }}
            />
          ))}
          <span className="text-[13px] font-bold tracking-[0.2em] text-white">RASPORED</span>
        </div>
        <div className="relative px-4 pt-3 pb-4" style={{ perspective: 900 }}>
          <div className="grid grid-cols-7 gap-1.5">
            {DAYS.map((d, i) => (
              <span key={i} className="text-center text-[10px] font-semibold text-text-3">
                {d}
              </span>
            ))}
            {Array.from({ length: 21 }, (_, k) => {
              const col = k % 7;
              const row = Math.floor(k / 7);
              const block = BLOCKS.findIndex(([c, r]) => c === col && r === row);
              return (
                <div key={k} className="relative h-10 overflow-hidden rounded-[6px] bg-white/[0.05]">
                  {block >= 0 ? (
                    <motion.span
                      className={`absolute inset-1 rounded-[4px] ${BLOCKS[block][2]}`}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 0.9 }}
                      transition={{ delay: 0.6 + block * 0.03, type: "spring", stiffness: 500, damping: 24 }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* last week's page tears up and away */}
          <motion.div
            className="absolute inset-x-2 top-1 bottom-2 flex flex-col items-center justify-center gap-2 rounded-[10px] border border-white/10 bg-[linear-gradient(180deg,#f6f3ec,#e6e2d8)] text-[#2a2a2e] shadow-[0_10px_30px_rgba(0,0,0,0.4)]"
            style={{ transformOrigin: "top center", backfaceVisibility: "hidden" }}
            initial={{ rotateX: 0, opacity: 1 }}
            animate={{ rotateX: [0, 8, 110], opacity: [1, 1, 0], y: [0, 0, -20] }}
            transition={{ delay: 0.2, duration: 0.55, times: [0, 0.2, 1], ease: "easeIn" }}
          >
            <CalendarDays className="h-9 w-9 text-accent" strokeWidth={1.6} />
            <span className="text-[30px] leading-none font-black tracking-tight">Nova nedelja</span>
          </motion.div>
        </div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------- Recenzije */

const STAR = "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z";
const SPARKS = [
  [0, -16], [14, -8], [14, 10], [-14, 10], [-14, -8],
] as const;

export function ReviewsScene() {
  return (
    <Stage glow="rgba(255,197,61,0.2)" label="Recenzije" pill={{ icon: Star, text: "Gosti su zadovoljni", tone: "accent" }}>
      <div className="relative">
        <div className={`relative w-[330px] px-6 pt-5 pb-6 ${PANEL}`}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ff8a5c,#ff6b35)] text-[14px] font-bold text-white">
              M
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="h-2 w-24 rounded-full bg-white/30" />
              <span className="h-1.5 w-16 rounded-full bg-white/15" />
            </div>
            <span className="ml-auto font-mono text-[28px] leading-none font-bold text-[#FFC53D] [text-shadow:0_0_14px_rgba(255,197,61,0.5)]">
              <Counter from={0} to={4.8} delay={0.3} duration={0.8} format={(v) => v.toFixed(1).replace(".", ",")} />
            </span>
          </div>
          <div className="mt-5 flex justify-between">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="relative">
                <svg viewBox="0 0 24 24" className="h-11 w-11">
                  <path d={STAR} fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.15)" strokeLinejoin="round" />
                  <motion.path
                    d={STAR}
                    fill={GOLD}
                    strokeLinejoin="round"
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: [0, 1.35, 1], opacity: 1 }}
                    transition={{ delay: 0.3 + i * 0.11, duration: 0.3 }}
                  />
                </svg>
                {SPARKS.map(([x, y], k) => (
                  <motion.span
                    key={k}
                    className="absolute top-1/2 left-1/2 h-1 w-1 rounded-full bg-[#FFC53D]"
                    initial={{ opacity: 0, x: 0, y: 0 }}
                    animate={{ opacity: [0, 1, 0], x: x * 1.6, y: y * 1.6 }}
                    transition={{ delay: 0.4 + i * 0.11, duration: 0.45, ease: "easeOut" }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-col gap-2">
            {[92, 78, 54].map((w, i) => (
              <motion.span
                key={i}
                className="h-1.5 rounded-full bg-white/15"
                initial={{ width: 0 }}
                animate={{ width: `${w}%` }}
                transition={{ delay: 0.75 + i * 0.06, duration: 0.3, ease }}
              />
            ))}
          </div>
        </div>
        <span className="absolute -bottom-2.5 left-10 h-5 w-5 rotate-45 border-r border-b border-white/10 bg-[#30333a]" />
      </div>
    </Stage>
  );
}

/* ----------------------------------------------------------- Trebovanje */

export function RequisitionScene() {
  return (
    <Stage label="Trebovanje" pill={{ icon: Inbox, text: "Novi zahtevi stigli", tone: "accent" }}>
      <div className="relative h-[250px] w-[300px]">
        <div className="absolute inset-x-3 bottom-10 h-16 rounded-t-[10px] bg-[#1b1d21]" />
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className={`absolute left-1/2 -ml-[105px] h-[150px] w-[210px] rounded-[8px] px-4 pt-4 shadow-[0_12px_24px_-10px_rgba(0,0,0,0.6)] ${PAPER}`}
            style={{ bottom: 34 + i * 9 }}
            initial={{ x: 380, y: -180, rotate: 28, opacity: 0 }}
            animate={{ x: (i - 1) * 6, y: 0, rotate: (i - 1) * 3, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.16, type: "spring", stiffness: 260, damping: 24 }}
          >
            <div className="flex items-center justify-between border-b border-[#2a2a2e]/20 pb-1.5">
              <span className="text-[10px] font-bold tracking-[0.16em]">TREBOVANJE</span>
              <span className="font-mono text-[9px] text-[#2a2a2e]/50">#{17 + i}</span>
            </div>
            <div className="mt-2.5 flex flex-col gap-2">
              {[80, 60, 70].map((w, k) => (
                <span key={k} className="h-1.5 rounded-full bg-[#2a2a2e]/20" style={{ width: `${w - i * 8}%` }} />
              ))}
            </div>
          </motion.div>
        ))}
        {/* tray front */}
        <div className={`absolute inset-x-0 bottom-0 flex h-[62px] items-center justify-center ${PANEL}`}>
          <span className="h-1.5 w-20 rounded-full bg-black/40" />
        </div>
        <motion.span
          className="absolute -top-1 -right-3 flex h-10 w-10 items-center justify-center rounded-full bg-accent text-[15px] font-bold text-white shadow-[0_0_20px_rgba(255,107,53,0.6)]"
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.25, 1] }}
          transition={{ delay: 0.75, duration: 0.3 }}
        >
          <Counter from={0} to={3} delay={0.2} duration={0.6} format={(v) => String(Math.round(v))} />
        </motion.span>
      </div>
    </Stage>
  );
}

/* --------------------------------------------------------- Narudžbenice */

export function DeliveryScene() {
  return (
    <Stage label="Narudžbenice" pill={{ icon: Truck, text: "Isporuka stigla", tone: "success" }}>
      <div className="relative h-[190px] w-[460px] overflow-hidden">
        {/* road */}
        <div className="absolute inset-x-0 bottom-0 h-10 rounded-[10px] bg-[#1b1d21]">
          <motion.div
            className="absolute top-1/2 h-1 w-[200%] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.35)_0_28px,transparent_28px_56px)]"
            initial={{ x: 0 }}
            animate={{ x: -224 }}
            transition={{ duration: 0.75, ease: [0.2, 0.6, 0.3, 1] }}
          />
        </div>
        {/* truck */}
        <motion.div
          className="absolute bottom-6 left-1/2 -ml-[105px]"
          initial={{ x: -420 }}
          animate={{ x: [-420, 14, -4, 0] }}
          transition={{ duration: 0.9, times: [0, 0.75, 0.9, 1], ease: "easeOut" }}
        >
          <motion.svg
            width="210"
            height="120"
            viewBox="0 0 210 120"
            className="overflow-visible"
            animate={{ rotate: [0, 0, -2.5, 1, 0] }}
            transition={{ duration: 0.9, times: [0, 0.7, 0.8, 0.9, 1] }}
            style={{ transformOrigin: "160px 100px" }}
          >
            <rect x="2" y="12" width="136" height="74" rx="7" fill="#eceef2" />
            <rect x="2" y="56" width="136" height="9" fill={ACCENT} />
            <rect x="12" y="22" width="40" height="5" rx="2.5" fill="#c4c8cf" />
            <path d="M138 34 h42 l26 26 v26 h-68z" fill={ACCENT} />
            <path d="M146 40 h29 l17 17 h-46z" fill="#1c2b3a" />
            <path d="M150 43 h8 l-4 11 h-6z" fill="#fff" opacity="0.25" />
            <rect x="196" y="74" width="12" height="7" rx="2" fill="#ffd27a" />
            <rect x="0" y="84" width="208" height="6" rx="3" fill="#2a2d33" />
            {[38, 168].map((cx) => (
              <motion.g
                key={cx}
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
                initial={{ rotate: 0 }}
                animate={{ rotate: 900 }}
                transition={{ duration: 0.75, ease: "easeOut" }}
              >
                <circle cx={cx} cy="92" r="15" fill="#151518" stroke="#3a3d44" strokeWidth="4" />
                <circle cx={cx} cy="92" r="5" fill="#9aa0a8" />
                <rect x={cx - 1.5} y="80" width="3" height="8" fill="#9aa0a8" />
              </motion.g>
            ))}
          </motion.svg>
          {/* exhaust puffs */}
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute bottom-3 -left-3 h-5 w-5 rounded-full bg-white/25 blur-[3px]"
              initial={{ opacity: 0, x: 0, scale: 0.4 }}
              animate={{ opacity: [0, 0.6, 0], x: -40 - i * 14, y: -10 - i * 6, scale: 1.6 }}
              transition={{ delay: 0.1 + i * 0.18, duration: 0.6 }}
            />
          ))}
          <motion.span
            className="absolute -top-9 left-[60px] flex h-9 w-9 items-center justify-center rounded-full bg-success text-white shadow-[0_0_18px_rgba(46,204,113,0.5)]"
            initial={{ scale: 0, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ delay: 0.9, type: "spring", stiffness: 500, damping: 18 }}
          >
            <Package className="h-4 w-4" strokeWidth={2.4} />
          </motion.span>
        </motion.div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------ Skladište */

const BINS = [
  ["bg-[#c9925a]", "bg-[#c9925a]", "bg-[#7cb3e8]", "bg-[#c9925a]"],
  ["bg-[#7cb3e8]", "bg-[#7cb3e8]", "bg-[#c9925a]", "bg-[#8fd3a8]"],
  ["bg-[#c9925a]", "bg-[#8fd3a8]", "bg-[#c9925a]", "bg-[#c9925a]"],
];

export function StorageScene() {
  return (
    <Stage glow="rgba(141,189,255,0.2)" label="Skladište" pill={{ icon: Package, text: "Stanje ažurirano", tone: "blue" }}>
      <div className={`relative w-[300px] p-3 ${PANEL}`}>
        <div className="mb-2 h-4 rounded-[6px] bg-[linear-gradient(180deg,#5a5f68,#2f3238)] shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]" />
        <div className="relative h-[220px] overflow-hidden rounded-[8px] bg-[#101114]">
          <motion.div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(141,189,255,0.35),transparent_70%)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.5, 1] }}
            transition={{ delay: 0.5, duration: 0.4, times: [0, 0.4, 0.6, 1] }}
          />
          <div className="absolute inset-0 flex flex-col justify-end gap-0 px-3 pb-2">
            {BINS.map((row, r) => (
              <div key={r} className="flex h-[64px] items-end justify-center gap-2 border-b-[4px] border-[#5a5f68] pb-0.5">
                {row.map((c, k) => (
                  <motion.span
                    key={k}
                    className={`w-[54px] rounded-[3px] ${c} shadow-[inset_0_-6px_0_rgba(0,0,0,0.15)]`}
                    style={{ height: 34 + ((r + k) % 3) * 8 }}
                    initial={{ y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.55 + (r * 4 + k) * 0.025, duration: 0.25, ease }}
                  />
                ))}
              </div>
            ))}
          </div>
          {/* roller shutter */}
          <motion.div
            className="absolute inset-0 bg-[repeating-linear-gradient(180deg,#5c616a_0_12px,#454950_12px_14px,#3a3e45_14px_16px)] shadow-[0_6px_14px_rgba(0,0,0,0.6)]"
            initial={{ y: 0 }}
            animate={{ y: ["0%", "-6%", "-100%"] }}
            transition={{ delay: 0.15, duration: 0.75, times: [0, 0.2, 1], ease: "easeInOut" }}
          >
            <span className="absolute bottom-2 left-1/2 h-2 w-14 -translate-x-1/2 rounded-full bg-[#2a2d33]" />
          </motion.div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/40">
          <motion.span
            className="block h-full rounded-full bg-stock-blue shadow-[0_0_10px_var(--stock-blue)]"
            initial={{ width: "0%" }}
            animate={{ width: "82%" }}
            transition={{ delay: 0.7, duration: 0.5, ease }}
          />
        </div>
      </div>
    </Stage>
  );
}

/* ----------------------------------------------------------------- Uvoz */

export function ImportScene() {
  return (
    <Stage label="Uvoz" pill={{ icon: FileSpreadsheet, text: "Podaci uvezeni", tone: "success" }}>
      <motion.div
        className="relative flex h-[250px] w-[330px] flex-col items-center justify-center rounded-[20px] border-2 border-dashed bg-white/[0.03]"
        initial={{ borderColor: "rgba(255,255,255,0.18)" }}
        animate={{ borderColor: ["rgba(255,255,255,0.18)", "rgba(255,107,53,0.9)", "rgba(46,204,113,0.7)"] }}
        transition={{ delay: 0.35, duration: 0.8, times: [0, 0.3, 1] }}
      >
        <motion.div
          className="absolute top-5 flex items-center gap-1.5 text-[11px] font-medium text-text-3"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ delay: 0.35, duration: 0.2 }}
        >
          <Upload className="h-3.5 w-3.5" />
          Prevuci fajl ovde
        </motion.div>

        <motion.div
          className="relative flex h-[92px] w-[74px] flex-col items-center justify-end rounded-[8px] bg-[linear-gradient(180deg,#3fbf6f,#23914f)] pb-2 shadow-[0_16px_30px_-12px_rgba(0,0,0,0.8)]"
          initial={{ y: -260, rotate: -14, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 18, opacity: { duration: 0.1, delay: 0.1 } }}
        >
          <span className="absolute top-0 right-0 h-5 w-5 rounded-bl-[6px] bg-white/35" />
          <div className="mb-2 grid grid-cols-3 gap-0.5">
            {Array.from({ length: 9 }, (_, k) => (
              <span key={k} className="h-1.5 w-3 rounded-[1px] bg-white/60" />
            ))}
          </div>
          <span className="text-[11px] font-black tracking-wider text-white">CSV</span>
        </motion.div>

        <div className="mt-4 h-1.5 w-[200px] overflow-hidden rounded-full bg-black/40">
          <motion.span
            className="block h-full rounded-full bg-success"
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ delay: 0.45, duration: 0.5, ease: "easeInOut" }}
          />
        </div>
        <span className="mt-1.5 font-mono text-[11px] text-text-2">
          <Counter from={0} to={100} delay={0.45} duration={0.5} format={(v) => `${Math.round(v)}%`} />
        </span>

        <div className="mt-3 flex w-[240px] flex-col gap-1">
          {[0, 1, 2].map((r) => (
            <motion.div
              key={r}
              className="flex h-4 items-center gap-1.5 rounded-[4px] bg-white/[0.06] px-2"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.85 + r * 0.06, duration: 0.25, ease }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              <span className="h-1 w-[40%] rounded-full bg-white/25" />
              <span className="ml-auto h-1 w-[18%] rounded-full bg-white/15" />
            </motion.div>
          ))}
        </div>
      </motion.div>
    </Stage>
  );
}

/* ---------------------------------------------------------------- Otpad */

const SCRAPS = [
  { x: -38, rot: -40, color: "bg-[#f08a3c]", w: 18, h: 30 },
  { x: 4, rot: 25, color: "bg-[#8fd36a]", w: 26, h: 22 },
  { x: 40, rot: 60, color: "bg-[#e9d48a]", w: 30, h: 16 },
];

export function WasteScene() {
  return (
    <Stage label="Otpad" pill={{ icon: Trash2, text: "Otpad zabeležen", tone: "accent" }}>
      <div className="relative flex h-[260px] w-[260px] items-end justify-center">
        {SCRAPS.map((s, i) => (
          <motion.span
            key={i}
            className={`absolute left-1/2 top-0 rounded-[6px] ${s.color} shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)]`}
            style={{ width: s.w, height: s.h, marginLeft: s.x - s.w / 2 }}
            initial={{ y: -40, opacity: 0, rotate: 0 }}
            animate={{ y: [-40, 40, 150], opacity: [0, 1, 1, 0], rotate: s.rot }}
            transition={{ delay: 0.3 + i * 0.12, duration: 0.45, times: [0, 0.4, 1], ease: "easeIn" }}
          />
        ))}
        <div className="relative w-[150px]">
          {/* lid hinged on the left edge */}
          <motion.div
            className="absolute -top-4 left-[-8px] h-4 w-[166px] rounded-[6px] bg-[linear-gradient(180deg,#5a5f68,#3a3e45)] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
            style={{ originX: 0, originY: 1 }}
            initial={{ rotate: 0 }}
            animate={{ rotate: [0, -70, -70, 0] }}
            transition={{ delay: 0.15, duration: 0.95, times: [0, 0.2, 0.75, 1], ease: "easeInOut" }}
          >
            <span className="absolute -top-2 left-1/2 h-2 w-8 -translate-x-1/2 rounded-t-[4px] bg-[#5a5f68]" />
          </motion.div>
          <div className={`flex h-[150px] items-center justify-center gap-4 ${PANEL} rounded-t-[4px] rounded-b-[18px]`}>
            {[0, 1, 2].map((k) => (
              <span key={k} className="h-[100px] w-1.5 rounded-full bg-black/25" />
            ))}
          </div>
        </div>
        <motion.div
          className="absolute right-[-28px] top-10 rounded-[10px] border border-accent/40 bg-accent/15 px-2.5 py-1 font-mono text-[13px] font-bold text-accent"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.55, type: "spring", stiffness: 320, damping: 18 }}
        >
          <Counter from={0} to={1840} delay={0.6} duration={0.55} format={(v) => `−${Math.round(v).toLocaleString("sr-RS")} RSD`} />
        </motion.div>
      </div>
    </Stage>
  );
}

/* -------------------------------------------------------------- Alergeni */

const DISHES: [width: number, icons: LucideIcon[]][] = [
  [62, [Wheat, Milk]],
  [48, [Egg]],
  [70, [Nut, Fish, Wheat]],
];

export function AllergenScene() {
  return (
    <Stage label="Alergeni" pill={{ icon: ShieldCheck, text: "Alergeni označeni", tone: "success" }}>
      <div className={`relative w-[300px] overflow-hidden rounded-[14px] px-5 py-5 shadow-[0_40px_70px_-30px_rgba(0,0,0,0.95)] ${PAPER}`}>
        <motion.span
          className="mb-4 block h-2.5 rounded-full bg-accent/70"
          initial={{ width: 0 }}
          animate={{ width: "45%" }}
          transition={{ delay: 0.1, duration: 0.25, ease }}
        />
        <div className="flex flex-col gap-4">
          {DISHES.map(([w, icons], r) => (
            <div key={r} className="flex h-7 items-center gap-2">
              <motion.span
                className="h-1.5 rounded-full bg-[#2a2a2e]/30"
                initial={{ width: 0 }}
                animate={{ width: `${w}%` }}
                transition={{ delay: 0.15 + r * 0.05, duration: 0.25, ease }}
              />
              <div className="ml-auto flex gap-1">
                {icons.map((Icon, k) => (
                  <motion.span
                    key={k}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white shadow-[0_4px_10px_-3px_rgba(255,107,53,0.7)]"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.45 + r * 0.17 + k * 0.06, type: "spring", stiffness: 420, damping: 16 }}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2.4} />
                  </motion.span>
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* scan line sweeping the menu */}
        <motion.span
          className="pointer-events-none absolute inset-x-0 h-10 bg-[linear-gradient(180deg,transparent,rgba(255,107,53,0.25),transparent)]"
          initial={{ top: "-20%" }}
          animate={{ top: "110%" }}
          transition={{ delay: 0.35, duration: 0.65, ease: "easeInOut" }}
        />
      </div>
    </Stage>
  );
}
