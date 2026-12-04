"use client";

import { useEffect, useRef, useState } from "react";
import { PortionTicket } from "./PortionTicket";
import { useCountUp } from "./useCountUp";

// Example only: chicken (100 din of the 200 din portion) gets 12% dearer.
// Net price is 800 din / 1.2 VAT, so trošak namirnica moves 30% → ~32%.
const NET_PRICE = 800 / 1.2;
const BASE_COST = 200;
const RAISED_COST = 212;
const HOLD_MS = { base: 2600, raised: 3400 };

const money = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Hero receipt that shows what the app does: an ingredient price changes and
 * the portion cost and trošak namirnica recalculate on their own. Loops only while
 * visible; static under reduced motion. The figures are decorative, so screen
 * readers get the fixed example.
 */
export function LivePortionTicket() {
  const ref = useRef<HTMLDivElement>(null);
  const [raised, setRaised] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    let visible = false;
    const update = () => setRunning(visible && document.visibilityState === "visible");
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setRaised((r) => !r), raised ? HOLD_MS.raised : HOLD_MS.base);
    return () => window.clearTimeout(timer);
  }, [running, raised]);

  const cost = useCountUp(raised ? RAISED_COST : BASE_COST, 900) ?? BASE_COST;
  const foodCost = Math.round((cost / NET_PRICE) * 100);

  return (
    <div ref={ref}>
      <PortionTicket
        changed={raised}
        cost={money.format(cost)}
        foodCost={`${foodCost}%`}
        note={
          <span
            aria-hidden="true"
            className="landing-ticket-note whitespace-nowrap rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning"
          >
            ↑ Piletina +12%
          </span>
        }
      />
    </div>
  );
}
