"use client";

import { SpeedInsights as VercelSpeedInsights } from "@vercel/speed-insights/next";

type VitalEvent = { type: "vital"; url: string; route?: string };

// Invite (/invite/[token]) and reservation (/r/[token]) links carry secrets in the path
// or query, so only the route pattern leaves the browser; events without one are dropped.
export function redactVital(event: VitalEvent): VitalEvent | null {
  if (!event.route) return null;
  return { ...event, url: new URL(event.url).origin + event.route };
}

/** Real-user Core Web Vitals (LCP, INP, CLS, FCP, TTFB) for Vercel Speed Insights. */
export function SpeedInsights() {
  return <VercelSpeedInsights beforeSend={redactVital} />;
}
