"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupportUnreadCount } from "@/lib/support/actions";
import { SUPPORT_PATH } from "@/lib/support/tickets";
import { useSupportTicketUpdates } from "./useSupportTicketUpdates";

export function useSupportUnread(userId?: string) {
  const [unread, setUnread] = useState<{ userId: string; count: number }>();
  const requestId = useRef(0);
  const router = useRouter();
  const pathname = usePathname();
  const refreshCount = useCallback(() => {
    if (!userId) return;
    const current = ++requestId.current;
    void getSupportUnreadCount().then((count) => {
      if (requestId.current === current && count !== null) setUnread({ userId, count });
    }).catch(() => {});
  }, [userId]);

  useEffect(() => {
    function onRead() {
      refreshCount();
      router.refresh();
    }
    refreshCount();
    window.addEventListener("support-replies-read", onRead);
    return () => window.removeEventListener("support-replies-read", onRead);
  }, [refreshCount, router]);

  useSupportTicketUpdates(userId, () => {
    refreshCount();
    if (pathname === SUPPORT_PATH) router.refresh();
  });

  return unread?.userId === userId ? unread?.count ?? 0 : 0;
}
