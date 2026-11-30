"use client";

import { motion, stagger, useAnimate } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";

export const motionEase = [0.22, 1, 0.36, 1] as const;
const cardLimit = 6;
const cardStagger = 0.04;
const cardEnter = { duration: 0.22, ease: motionEase };

export function MotionCard({ as = "article", index = 0, lift = true, className, children }: {
  as?: "article" | "li" | "div" | "section";
  index?: number;
  lift?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const Card = motion[as];
  const enter = !reduced && index < cardLimit;

  return (
    <Card
      className={className}
      initial={enter ? { opacity: 0, y: 8 } : false}
      animate={{
        opacity: 1, y: 0,
        transition: enter ? { ...cardEnter, delay: index * cardStagger } : { duration: 0 },
      }}
      whileHover={!reduced && lift ? { y: -2 } : undefined}
      transition={{ duration: 0.15, ease: motionEase }}
    >
      {children}
    </Card>
  );
}

export function useMobileCardEntrance(enabled: boolean) {
  const [scope, animate] = useAnimate<HTMLTableSectionElement>();
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!enabled || reduced || !scope.current) return;
    const mobile = window.matchMedia("(width < 48rem)");
    if (!mobile.matches) return;

    // Keep the table elements stable when switching between rows and cards.
    const rows = scope.current.querySelectorAll<HTMLTableRowElement>(`:scope > tr:nth-child(-n + ${cardLimit})`);
    if (!rows.length) return;
    const animation = animate(rows, { opacity: [0, 1], y: [8, 0] }, {
      ...cardEnter, delay: stagger(cardStagger),
    });
    function reset() {
      animation.stop();
      rows.forEach((row) => {
        row.style.removeProperty("opacity");
        row.style.removeProperty("transform");
      });
    }
    mobile.addEventListener("change", reset);
    return () => {
      mobile.removeEventListener("change", reset);
      reset();
    };
  }, [animate, enabled, reduced, scope]);

  return scope;
}
