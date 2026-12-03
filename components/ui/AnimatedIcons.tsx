"use client";

import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";

type IconProps = { className?: string; delay?: number };

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Lucide `Check` geometry; the stroke draws in once when it enters the viewport. */
export function AnimatedCheck({ className, delay = 0 }: IconProps) {
  const reduced = usePrefersReducedMotion();
  return (
    <svg {...svgProps} className={className}>
      <motion.path
        d="M20 6 9 17l-5-5"
        initial={reduced ? false : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.35, ease: "easeOut", delay }}
      />
    </svg>
  );
}

/** Lucide `Trash2` geometry; the lid lifts once on mount. */
export function AnimatedTrash({ className, delay = 0 }: IconProps) {
  const reduced = usePrefersReducedMotion();
  return (
    <svg {...svgProps} className={className}>
      <motion.g
        style={{ originX: "19px", originY: "6px" }}
        animate={reduced ? undefined : { y: [0, -2, 0], rotate: [0, 12, 0] }}
        transition={{ duration: 0.6, ease: "easeInOut", delay }}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </motion.g>
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </svg>
  );
}
