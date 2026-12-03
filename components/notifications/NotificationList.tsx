"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { markAlertRead } from "@/lib/alerts/actions";
import type { NotificationItem } from "@/lib/alerts/notifications";
import { formatShortDate } from "@/lib/utils/format";

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function markRead(id: string) {
    setPending(id);
    setError(null);
    try {
      const result = await markAlertRead({ alertId: id });
      if ("error" in result) {
        setError(result.error.message);
        return;
      }
      router.refresh();
    } catch {
      setError("Obaveštenje nije ažurirano. Pokušaj ponovo.");
    } finally {
      setPending(null);
    }
  }

  if (!items.length) return <p>Nema obaveštenja.</p>;

  return (
    <div className="grid gap-3">
      {error ? <p role="alert">{error}</p> : null}
      <ul className="grid gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className={`grid gap-2 rounded-lg border p-4 ${item.unread ? "border-border-strong bg-surface" : "border-border opacity-80"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">
                {item.unread ? <span className="sr-only">Nepročitano: </span> : null}
                {item.title}
              </h2>
              <time className="text-sm" dateTime={item.createdAt}>
                {formatShortDate(item.createdAt)}
              </time>
            </div>
            <p>{item.message}</p>
            <div className="flex flex-wrap gap-2">
              {item.href ? (
                <Link
                  href={item.href}
                  className="focus-ring inline-flex min-h-11 items-center rounded-lg border border-border-strong px-3 text-sm font-semibold"
                >
                  Otvori
                </Link>
              ) : null}
              {item.unread ? (
                <PrimaryButton
                  type="button"
                  variant="outline"
                  disabled={pending !== null}
                  loading={pending === item.id}
                  onClick={() => void markRead(item.id)}
                >
                  Označi kao pročitano
                </PrimaryButton>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
