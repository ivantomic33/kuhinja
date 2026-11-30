"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
};

export function Reveal({ children }: RevealProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      data-motion-surface
      initial={false}
      whileInView={reduced ? undefined : { opacity: [0, 1], y: [14, 0] }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
