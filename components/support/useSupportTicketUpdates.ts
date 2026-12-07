"use client";

import { useEffect, useRef } from "react";

let channelId = 0;

export function useSupportTicketUpdates(userId: string | undefined, onUpdate: () => void) {
  const update = useRef(onUpdate);
  useEffect(() => { update.current = onUpdate; }, [onUpdate]);

  useEffect(() => {
    if (!userId) return;
    const filter = {
      schema: "public",
      table: "support_tickets",
      ...(userId === "staff" ? {} : { filter: `user_id=eq.${userId}` }),
    };
    let subscribed = false;
    let active = true;
    let removeChannel: (() => void) | undefined;
    const sync = () => { if (active && !document.hidden) update.current(); };
    // Loaded after hydration so supabase-js stays out of every app page's first-load JS;
    // if the chunk fails to load (offline), the 30 s poll below still runs.
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (!active) return;
      const supabase = createClient();
      const channel = supabase.channel(`support-tickets:${userId}:${++channelId}`)
        .on("postgres_changes", { ...filter, event: "INSERT" }, sync)
        .on("postgres_changes", { ...filter, event: "UPDATE" }, sync)
        .subscribe((status) => {
          subscribed = status === "SUBSCRIBED";
          if (subscribed) sync();
        });
      removeChannel = () => void supabase.removeChannel(channel);
    }).catch(() => {});
    const timer = window.setInterval(() => { if (!subscribed) sync(); }, 30_000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      removeChannel?.();
    };
  }, [userId]);
}
