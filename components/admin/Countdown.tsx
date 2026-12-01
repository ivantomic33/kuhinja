"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/admin/format";

/** Live countdown to `until` (“22 h 46 min” / “29:41”). */
export function Countdown({ until }: { until: string }) {
  const target = Date.parse(until);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = now === null ? 0 : Math.max(0, (target - now) / 1000);
  return (
    <span className="cd" suppressHydrationWarning>
      {now === null ? "" : formatCountdown(seconds)}
    </span>
  );
}
