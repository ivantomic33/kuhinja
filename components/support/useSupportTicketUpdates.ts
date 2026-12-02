"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

let channelId = 0;

export function useSupportTicketUpdates(userId: string | undefined, onUpdate: () => void) {
  const update = useRef(onUpdate);
  useEffect(() => { update.current = onUpdate; }, [onUpdate]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const filter = {
      schema: "public",
      table: "support_tickets",
      ...(userId === "staff" ? {} : { filter: `user_id=eq.${userId}` }),
    };
    let subscribed = false;
    let active = true;
    const sync = () => { if (active && !document.hidden) update.current(); };
    const channel = supabase.channel(`support-tickets:${userId}:${++channelId}`)
      .on("postgres_changes", { ...filter, event: "INSERT" }, sync)
      .on("postgres_changes", { ...filter, event: "UPDATE" }, sync)
      .subscribe((status) => {
        subscribed = status === "SUBSCRIBED";
        if (subscribed) sync();
      });
    const timer = window.setInterval(() => { if (!subscribed) sync(); }, 30_000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      void supabase.removeChannel(channel);
    };
  }, [userId]);
}
