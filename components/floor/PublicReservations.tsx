"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { Star } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { TABLE_STATUS_LABEL, type FloorRoom, type FloorTable, type MenuItem, type TableStatus } from "@/lib/floor/layout";
import { createTableReservation } from "@/lib/floor/reservation-actions";
import { cn } from "@/lib/utils/cn";

const FloorPlan3D = dynamic(() => import("./FloorPlan3D"), {
  ssr: false,
  loading: () => <div className="aspect-[16/10] w-full animate-pulse rounded-xl bg-surface-2" aria-hidden="true" />,
});

export type VenueListItem = { id: string; name: string; rating: number; rating_count: number; table_count: number };
export type PublicTable = FloorTable & { id: string; status: TableStatus };
export type PublicVenue = { id: string; name: string; room: FloorRoom; menu: MenuItem[]; rating: number; ratingCount: number; tables: PublicTable[] };

const REFRESH_MS = 15_000;
const STATUS_DOT: Record<TableStatus, string> = { free: "bg-[#3fa45b]", reserved: "bg-[#d9483b]", unavailable: "bg-[#7a7672]" };
const price = (n: number) => `${n.toLocaleString("sr-Latn", { maximumFractionDigits: 2 })} RSD`;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("size-4", i <= Math.round(rating) ? "fill-[#f5b301] text-[#f5b301]" : "text-text-3")} />
      ))}
    </span>
  );
}

/** Guest view: venue list, 3D hall with live table statuses, rating and menu, reservation popup. */
export function PublicReservations({ venues, venue }: { venues: VenueListItem[]; venue: PublicVenue | null }) {
  const router = useRouter();
  const [picked, setPicked] = useState<PublicTable | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Other guests' reservations show up without a manual reload.
  useEffect(() => {
    if (!venue) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [venue, router]);

  function select(key: string | null) {
    const table = venue?.tables.find((t) => t.id === key) ?? null;
    if (!table) return;
    if (table.status !== "free") {
      setNotice(`Sto ${table.name} je ${TABLE_STATUS_LABEL[table.status].toLowerCase()}. Izaberi zeleni sto.`);
      return;
    }
    setNotice(null);
    setPicked(table);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr_18rem]">
      <nav aria-label="Lokali" className="tb-cd grid content-start gap-1 p-2">
        {venues.length === 0 ? (
          <p className="p-2 text-sm text-text-2">Još nijedan lokal ne prima rezervacije.</p>
        ) : (
          venues.map((v) => (
            <Link
              key={v.id}
              href={`/rezervacije?lokal=${v.id}`}
              aria-current={venue?.id === v.id ? "page" : undefined}
              className={cn(
                "focus-ring grid gap-0.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2",
                venue?.id === v.id && "bg-surface-2 font-semibold",
              )}
            >
              <span className="text-text">{v.name}</span>
              <span className="flex items-center gap-1 text-xs text-text-2">
                <Stars rating={v.rating} /> {v.rating.toLocaleString("sr-Latn")} ({v.rating_count}) · {v.table_count} stolova
              </span>
            </Link>
          ))
        )}
      </nav>

      {venue ? (
        <>
          <section aria-labelledby="hall-title" className="grid content-start gap-3">
            <h2 id="hall-title" className="text-lg font-semibold text-text">{venue.name}</h2>
            <FloorPlan3D
              hall={venue.room}
              items={venue.room.items.map((item, i) => ({ ...item, key: `item-${i}` }))}
              tables={venue.tables.map((t) => ({ ...t, key: t.id }))}
              selectedKey={picked?.id ?? null}
              canEdit={false}
              onSelect={select}
              onMove={() => undefined}
              className="aspect-[16/10] w-full bg-surface-2"
            />
            <ul className="flex flex-wrap gap-4 text-sm text-text-2" aria-label="Legenda">
              {(Object.keys(TABLE_STATUS_LABEL) as TableStatus[]).map((s) => (
                <li key={s} className="flex items-center gap-1.5">
                  <span className={cn("size-2.5 rounded-full", STATUS_DOT[s])} aria-hidden="true" /> {TABLE_STATUS_LABEL[s]}
                </li>
              ))}
            </ul>
            <p role="status" className="min-h-5 text-sm text-text-2">{notice ?? "Klikni na zeleni sto da ga rezervišeš."}</p>
            {/* Same tables as a list, for keyboard and screen-reader users. */}
            <ul className="flex flex-wrap gap-2" aria-label="Stolovi">
              {venue.tables.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className="focus-ring flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-sm disabled:opacity-60"
                    disabled={t.status !== "free"}
                    onClick={() => select(t.id)}
                  >
                    <span className={cn("size-2 rounded-full", STATUS_DOT[t.status])} aria-hidden="true" />
                    {t.name} · {t.seats} mesta · {TABLE_STATUS_LABEL[t.status]}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <aside aria-label="O lokalu" className="grid content-start gap-4">
            <section className="tb-cd grid gap-1 p-4" aria-labelledby="rating-title">
              <h2 id="rating-title" className="text-sm font-medium text-text-2">Ocena</h2>
              <p className="flex items-center gap-2">
                <Stars rating={venue.rating} />
                <span className="font-semibold text-text">{venue.rating.toLocaleString("sr-Latn")}</span>
                <span className="sr-only">od 5 zvezdica</span>
              </p>
              <p className="text-sm text-text-2">Broj ocena: {venue.ratingCount}</p>
            </section>
            <section className="tb-cd grid gap-2 p-4" aria-labelledby="menu-title">
              <h2 id="menu-title" className="text-sm font-medium text-text-2">Meni</h2>
              {venue.menu.length === 0 ? (
                <p className="text-sm text-text-2">Lokal još nije dodao meni.</p>
              ) : (
                <ul className="grid gap-1.5 text-sm">
                  {venue.menu.map((m, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span className="text-text">{m.name}</span>
                      <span className="whitespace-nowrap font-medium text-text">{price(m.price)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </>
      ) : (
        <p className="tb-cd p-6 text-text-2 lg:col-span-2">Izaberi lokal sa liste da vidiš raspored stolova, meni i ocenu.</p>
      )}

      <ReserveSheet
        table={picked}
        onClose={() => setPicked(null)}
        onDone={(name) => {
          setPicked(null);
          setNotice(`Sto ${name} je rezervisan. Lokal je dobio tvoju rezervaciju.`);
          router.refresh();
        }}
      />
    </div>
  );
}

function ReserveSheet({ table, onClose, onDone }: { table: PublicTable | null; onClose: () => void; onDone: (name: string) => void }) {
  const id = useId();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!table) return;
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result = await createTableReservation({
        tableId: table.id,
        email: String(form.get("email") ?? "").trim(),
        phone: String(form.get("phone") ?? "").trim(),
        note: String(form.get("note") ?? ""),
      });
      if ("error" in result) {
        setError(result.error.message);
        if (result.error.code === "VERSION_CONFLICT" || result.error.code === "NOT_FOUND") router.refresh();
        return;
      }
      setError(null);
      onDone(result.data.tableName);
    });
  }

  return (
    <BottomSheet
      open={table !== null}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title={table ? `Rezerviši sto ${table.name}` : "Rezerviši sto"}
      description={table ? `${table.seats} mesta` : undefined}
    >
      <form className="grid gap-3" onSubmit={submit}>
        <div className="grid gap-1">
          <label htmlFor={`${id}-email`} className="text-sm font-medium text-text-2">Email</label>
          <input id={`${id}-email`} name="email" type="email" required maxLength={254} autoComplete="email" className="field-control" />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-phone`} className="text-sm font-medium text-text-2">Broj telefona</label>
          <input id={`${id}-phone`} name="phone" type="tel" required minLength={6} maxLength={30} autoComplete="tel" className="field-control" />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-note`} className="text-sm font-medium text-text-2">Napomena (opciono)</label>
          <textarea id={`${id}-note`} name="note" maxLength={500} rows={3} className="field-control" />
        </div>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <PrimaryButton type="submit" loading={pending} fullWidth>Rezerviši</PrimaryButton>
      </form>
    </BottomSheet>
  );
}
