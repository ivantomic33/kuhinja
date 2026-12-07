"use client";

import { LazyMotion } from "framer-motion";
import type { ReactNode } from "react";

// domAnimation (animate, exit, hover/tap/focus, inView) loads after hydration instead of in first-load JS.
// Children must use `m.*`, not `motion.*`; layout/drag would need domMax.
const loadFeatures = () => import("./motion-features").then((mod) => mod.default);

export function LazyDomMotion({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadFeatures}>{children}</LazyMotion>;
}
