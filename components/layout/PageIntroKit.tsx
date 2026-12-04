"use client";

import { useEffect, type ReactNode } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import type { LucideIcon } from "lucide-react";

/** Shared pieces for the PageIntro scenes. */

export const ease = [0.22, 1, 0.36, 1] as const;

export const PANEL =
  "rounded-[18px] border border-white/10 bg-[linear-gradient(135deg,#43474f,#2a2d33_45%,#363a41)] shadow-[0_40px_70px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.14)]";

export const PAPER = "bg-[linear-gradient(180deg,#e6e2d8,#f6f3ec_14%,#f6f3ec)] text-[#2a2a2e]";

export function Counter({
  from,
  to,
  delay,
  duration,
  format,
}: {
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

const TONES = {
  accent: "border-accent/40 bg-accent/15 text-accent",
  success: "border-success/40 bg-success/15 text-success",
  blue: "border-stock-blue/40 bg-stock-blue/15 text-stock-blue",
} as const;

/** Backdrop, glow, entrance/exit and the caption row every scene shares. */
export function Stage({
  glow = "rgba(255,107,53,0.2)",
  label,
  pill,
  children,
}: {
  glow?: string;
  label: string;
  pill: { icon: LucideIcon; text: string; tone: keyof typeof TONES };
  children: ReactNode;
}) {
  const Icon = pill.icon;
  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-background"
      exit={{ opacity: 0, filter: "blur(8px)", transition: { duration: 0.35 } }}
    >
      <motion.div
        className="absolute h-[500px] w-[500px] rounded-full"
        style={{ background: `radial-gradient(circle, ${glow}, transparent 62%)` }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2, duration: 0.6, ease }}
      />
      <motion.div
        className="relative"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease }}
        exit={{ scale: 1.1, transition: { duration: 0.35 } }}
      >
        {children}
      </motion.div>
      <motion.div
        className="relative flex items-center gap-2.5"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.25 }}
      >
        <span className="text-ui-sm font-medium text-text-2">{label}</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${TONES[pill.tone]}`}
        >
          <Icon className="h-3 w-3" strokeWidth={2.5} />
          {pill.text}
        </span>
      </motion.div>
    </motion.div>
  );
}
