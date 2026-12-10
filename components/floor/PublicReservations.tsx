"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Armchair, ArrowDown, Calendar, Check, CircleAlert, CircleCheck, Clock, Mail, Minus, MousePointerClick, Plus, Star, Store, Users, Utensils } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { StatusChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/security/Turnstile";
import {
  RESERVATION_DAYS_AHEAD,
  RESERVATION_GUESTS_MAX,
  TABLE_STATUS_DOT,
  TABLE_STATUS_LABEL,
  TABLE_STATUS_TONE,
  formatSlot,
  fromSlotInput,
  toSlotInput,
  type FloorRoom,
  type FloorTable,
  type MenuItem,
  type TableStatus,
  type VenueLocation,
} from "@/lib/floor/layout";
import { createTableReservation } from "@/lib/floor/reservation-actions";
import { cn } from "@/lib/utils/cn";
import fx from "./reservations.module.css";
import { VenueLocationCard } from "./VenueLocationCard";

const FloorPlan3D = dynamic(() => import("./FloorPlan3D"), {
  ssr: false,
  loading: () => <div className="aspect-[16/10] w-full animate-pulse bg-surface-2" aria-hidden="true" />,
});

export type VenueListItem = { id: string; name: string; rating: number; rating_count: number; table_count: number };
export type PublicTable = FloorTable & { id: string; status: TableStatus };
export type PublicVenue = { id: string; name: string; room: FloorRoom; menu: MenuItem[]; location: VenueLocation | null; rating: number; ratingCount: number; tables: PublicTable[] };

const REFRESH_MS = 15_000;
const price = (n: number) => `${n.toLocaleString("sr-Latn", { maximumFractionDigits: 2 })} RSD`;
const guestsLabel = (n: number) => `${n} ${n === 1 ? "gost" : "gostiju"}`;
// Serbian plural: 1/21 sto, 2–4/22–24 stola, else stolova (11–14 always stolova).
const freeLabel = (n: number) => {
  const d = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  if (d === 1 && !teen) return `${n} slobodan sto`;
  if (d >= 2 && d <= 4 && !teen) return `${n} slobodna stola`;
  return `${n} slobodnih stolova`;
};

function Stars({ rating, size = "size-3.5" }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(size, i <= Math.round(rating) ? "fill-[#f5b301] text-[#f5b301]" : "text-text-3")} />
      ))}
    </span>
  );
}

/** Guest view: venue list, slot picker, 3D hall with live table statuses for that slot, rating and menu, reservation popup. */
export function PublicReservations({ venues, venue, at, guests }: { venues: VenueListItem[]; venue: PublicVenue | null; at: string; guests: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<PublicTable | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Too small for the party = not bookable, shown like an unavailable table.
  const tables = (venue?.tables ?? []).map((t) => (t.status === "free" && t.seats < guests ? { ...t, status: "unavailable" as const } : t));
  const freeCount = tables.filter((t) => t.status === "free").length;
  const query = (v: string, slot = at, people = guests) => `/rezervacije?lokal=${v}&termin=${encodeURIComponent(slot)}&gosti=${people}`;

  // Other guests' reservations show up without a manual reload.
  useEffect(() => {
    if (!venue) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [venue, router]);

  function select(key: string | null) {
    const table = tables.find((t) => t.id === key) ?? null;
    if (!table) return;
    setSuccess(null);
    if (table.seats < guests) {
      setNotice(`Sto ${table.name} ima ${table.seats} mesta, a vas je ${guests}. Izaberi veći sto.`);
      return;
    }
    if (table.status !== "free") {
      setNotice(`Sto ${table.name} je ${TABLE_STATUS_LABEL[table.status].toLowerCase()}. Izaberi zeleni sto.`);
      return;
    }
    setNotice(null);
    setPicked(table);
  }

  if (venues.length === 0) {
    return (
      <EmptyState
        icon={<Store />}
        title="Još nijedan lokal ne prima rezervacije"
        description="Kad restorani uključe rezervacije, pojaviće se ovde."
      />
    );
  }

  return (
    <div className="grid gap-12">
      <nav aria-labelledby="venues-title" className="grid gap-4">
        <h2 id="venues-title" className={cn(fx.serif, "text-2xl font-medium text-text")}>Lokali</h2>
        <ul className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {venues.map((v, i) => {
            const active = venue?.id === v.id;
            return (
              <li key={v.id} className="min-w-[16rem] snap-start sm:min-w-0">
                <Link
                  href={query(v.id)}
                  aria-current={active ? "page" : undefined}
                  className={cn("focus-ring group flex h-full flex-col overflow-hidden rounded-2xl", fx.card, fx.lift, active && fx.venueActive)}
                >
                  <span className={cn("relative grid h-28 place-items-center", i % 2 ? fx.coverAlt : fx.cover)} aria-hidden="true">
                    <span className={cn(fx.serif, "text-5xl font-medium italic opacity-90")}>{v.name.trim().charAt(0).toUpperCase() || "?"}</span>
                    <Utensils className="absolute right-3 top-3 size-4 opacity-60" />
                    {active ? (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-xs font-medium backdrop-blur">
                        <Check className="size-3" /> Izabrano
                      </span>
                    ) : null}
                  </span>
                  <span className="grid gap-1.5 p-4">
                    <span className={cn(fx.serif, "truncate text-lg font-medium text-text")}>{v.name}</span>
                    <span className="flex items-center gap-1.5 text-xs text-text-2">
                      <Stars rating={v.rating} />
                      <span className="font-medium tabular-nums text-text">{v.rating.toLocaleString("sr-Latn")}</span>
                      <span>({v.rating_count})</span>
                      <span aria-hidden="true">·</span>
                      <span>{v.table_count} stolova</span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {venue ? (
        <div className="grid gap-8">
        {/* First thing a guest sees after picking a venue: where it is. */}
        {venue.location ? (
          <VenueLocationCard
            name={venue.name}
            location={venue.location}
            className="aspect-[4/3] w-full sm:aspect-[21/9]"
            action={
              <a href="#sala" className="focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-black/15 px-4 text-sm font-semibold text-[#121417] transition hover:bg-black/5">
                Rezerviši sto <ArrowDown className="size-4" aria-hidden="true" />
              </a>
            }
          />
        ) : null}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
          <section aria-labelledby="hall-title" className="grid min-w-0 content-start gap-6">
            <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--warm-line)] pb-5">
              <div className="grid gap-2">
                <h2 id="hall-title" className={cn(fx.serif, "text-[clamp(1.75rem,3.5vw,2.5rem)] font-medium leading-tight text-text")}>{venue.name}</h2>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-2">
                  <Stars rating={venue.rating} size="size-4" />
                  <span className="font-semibold tabular-nums text-text">{venue.rating.toLocaleString("sr-Latn")}</span>
                  <span className="sr-only">od 5 zvezdica</span>
                  <span>· {venue.ratingCount} ocena</span>
                  <span aria-hidden="true">·</span>
                  <span>{tables.length} stolova</span>
                </p>
              </div>
              <StatusChip tone={freeCount > 0 ? "ok" : "bad"} dot>
                {freeCount} od {tables.length} slobodno
              </StatusChip>
            </header>

            <div id="sala" className="grid scroll-mt-24 gap-3">
              <div className={cn("relative overflow-hidden rounded-3xl", fx.hall)}>
                <FloorPlan3D
                  hall={venue.room}
                  items={venue.room.items.map((item, i) => ({ ...item, key: `item-${i}` }))}
                  tables={tables.map((t) => ({ ...t, key: t.id }))}
                  selectedKey={picked?.id ?? null}
                  canEdit={false}
                  onSelect={select}
                  onMove={() => undefined}
                  className="aspect-[4/3] w-full bg-surface-2 sm:aspect-[16/9]"
                />
                <ul
                  className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap gap-x-4 gap-y-1 justify-self-start rounded-2xl bg-black/55 px-3.5 py-2 text-xs text-[var(--warm-cream)] backdrop-blur sm:right-auto"
                  aria-label="Legenda"
                >
                  {(Object.keys(TABLE_STATUS_LABEL) as TableStatus[]).map((s) => (
                    <li key={s} className="flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-full", TABLE_STATUS_DOT[s])} aria-hidden="true" /> {TABLE_STATUS_LABEL[s]}
                    </li>
                  ))}
                </ul>
              </div>

              <p
                role="status"
                className={cn(
                  "flex min-h-11 items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm",
                  success
                    ? "border-[var(--success-line)] bg-[var(--success-soft)] text-success"
                    : notice
                      ? "border-[var(--warning-line)] bg-[var(--warning-soft)] text-warning"
                      : "border-[var(--warm-line)] text-text-2",
                )}
              >
                {success ? <CircleCheck className="size-4 shrink-0" aria-hidden="true" /> : notice ? <CircleAlert className="size-4 shrink-0" aria-hidden="true" /> : <MousePointerClick className="size-4 shrink-0 text-[var(--warm-amber)]" aria-hidden="true" />}
                {success ?? notice ?? `Statusi za ${formatSlot(at)}. Klikni na zeleni sto da ga rezervišeš.`}
              </p>
            </div>

            <section aria-labelledby="tables-title" className="grid gap-3">
              <h3 id="tables-title" className={cn(fx.serif, "text-xl font-medium text-text")}>Stolovi</h3>
              {/* Same tables as a list, for keyboard and screen-reader users. */}
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {tables.map((t) => {
                  const free = t.status === "free";
                  const selected = picked?.id === t.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        className={cn(
                          "focus-ring grid w-full gap-3 rounded-2xl p-4 text-left",
                          fx.card,
                          fx.lift,
                          free ? "hover:border-[var(--success-line)]" : "cursor-not-allowed opacity-50",
                          selected && fx.venueActive,
                        )}
                        disabled={!free}
                        aria-pressed={selected}
                        onClick={() => select(t.id)}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className={cn(fx.serif, "text-2xl font-medium leading-none text-text")}>{t.name}</span>
                          <span className="flex items-center gap-1 text-xs text-text-2">
                            <Users className="size-3.5" aria-hidden="true" /> {t.seats}
                            <span className="sr-only">mesta</span>
                          </span>
                        </span>
                        <StatusChip tone={TABLE_STATUS_TONE[t.status]} dot className="justify-self-start">
                          {TABLE_STATUS_LABEL[t.status]}
                        </StatusChip>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="menu-title" className={fx.menuTable}>
              <header className="grid justify-items-center gap-1 text-center">
                <span className="text-xs font-medium uppercase tracking-[0.3em] text-[#f3e9d6]/70">{venue.name}</span>
                <h3 id="menu-title" className={cn(fx.serif, "text-3xl italic text-[#f3e9d6]")}>
                  Meni
                </h3>
              </header>
              {venue.menu.length === 0 ? (
                <p className="text-center text-sm text-[#f3e9d6]/70">Lokal još nije dodao meni.</p>
              ) : (
                <div className={fx.menuFold}>
                  {/* Trifold: items split evenly over three panels; the outer ones unfold on scroll. */}
                  {[0, 1, 2].map((c) => {
                    const from = Math.floor((c * venue.menu.length) / 3);
                    return (
                      <ul key={c} className={fx.menuPanel}>
                        {venue.menu.slice(from, Math.floor(((c + 1) * venue.menu.length) / 3)).map((m, i) => (
                          <li key={from + i} className="flex items-baseline gap-2">
                            <span className="min-w-0 break-words font-medium">{m.name}</span>
                            <span className={cn("min-w-4 flex-1", fx.menuLeader)} aria-hidden="true" />
                            <span className="whitespace-nowrap tabular-nums">{price(m.price)}</span>
                          </li>
                        ))}
                      </ul>
                    );
                  })}
                </div>
              )}
              <p className={cn(fx.serif, "flex items-center justify-center gap-2 text-sm italic text-[#f3e9d6]/70")}>
                <Utensils className="size-4" aria-hidden="true" /> Prijatno!
              </p>
            </section>
          </section>

          {/* Booking card comes first on mobile: pick the slot, then the table. */}
          <aside aria-labelledby="booking-title" className={cn("order-first grid gap-5 rounded-3xl p-6 lg:sticky lg:top-24 lg:order-none", fx.booking)}>
            <div className="grid gap-1">
              <h2 id="booking-title" className={cn(fx.serif, "text-2xl font-medium text-text")}>Rezerviši sto</h2>
              <p className="text-sm text-text-2">Bez naplate · potvrda stiže emailom</p>
            </div>

            <SlotPicker
              at={at}
              guests={guests}
              onChange={(slot, people) => {
                setPicked(null);
                setNotice(null);
                setSuccess(null);
                router.replace(query(venue.id, slot, people), { scroll: false });
              }}
            />

            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--warm-line)] px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--warm-amber)_14%,transparent)] text-[var(--warm-amber)]" aria-hidden="true">
                <Armchair className="size-4" />
              </span>
              <span className="grid min-w-0 text-sm">
                <span className="text-xs text-text-3">Sto</span>
                <span className="truncate font-medium text-text">{picked ? `${picked.name} · ${picked.seats} mesta` : "Izaberi zeleni sto u sali"}</span>
              </span>
            </div>

            <a
              href="#sala"
              className={cn("focus-ring flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition", fx.cta)}
            >
              {freeCount > 0 ? `${freeLabel(freeCount)} · izaberi u sali` : "Nema slobodnih stolova, probaj drugi termin"}
              <ArrowDown className="size-4 lg:hidden" aria-hidden="true" />
            </a>

            <p className="flex items-center gap-2 text-xs text-text-3">
              <Mail className="size-3.5 shrink-0" aria-hidden="true" /> Lokal potvrđuje ili odbija zahtev emailom.
            </p>
          </aside>
        </div>
        </div>
      ) : (
        <EmptyState
          icon={<MousePointerClick />}
          title="Izaberi lokal"
          description="Klikni na lokal iznad da vidiš raspored stolova, meni i ocenu."
        />
      )}

      <ReserveSheet
        table={picked}
        at={at}
        guests={guests}
        onClose={() => setPicked(null)}
        onDone={(name) => {
          setPicked(null);
          setSuccess(`Poslali smo ti email. Potvrdi rezervaciju stola ${name} u narednih 15 minuta.`);
          router.refresh();
        }}
      />
    </div>
  );
}

function ReserveSheet({ table, at, guests, onClose, onDone }: {
  table: PublicTable | null;
  at: string;
  guests: number;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const id = useId();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [botToken, setBotToken] = useState<string | null>(null);
  // Turnstile tokens are single-use: bump to remount the widget after each attempt.
  const [botCheck, setBotCheck] = useState(0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!table) return;
    if (TURNSTILE_SITE_KEY && !botToken) {
      setError("Provera da nisi bot još traje. Pokušaj za trenutak.");
      return;
    }
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result = await createTableReservation({
        tableId: table.id,
        email: String(form.get("email") ?? "").trim(),
        phone: String(form.get("phone") ?? "").trim(),
        note: String(form.get("note") ?? ""),
        startsAt: at,
        guests,
      }, botToken);
      setBotToken(null);
      setBotCheck((n) => n + 1);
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
      description={table ? `${formatSlot(at)} · ${guestsLabel(guests)} · sto za ${table.seats}` : undefined}
    >
      <form className="grid gap-3" onSubmit={submit}>
        {table ? (
          <div className="flex flex-wrap gap-2" aria-hidden="true">
            <StatusChip><Calendar className="size-3.5" /> {formatSlot(at)}</StatusChip>
            <StatusChip><Users className="size-3.5" /> {guestsLabel(guests)}</StatusChip>
            <StatusChip tone="ok"><Armchair className="size-3.5" /> Sto {table.name}</StatusChip>
          </div>
        ) : null}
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
        {table ? <Turnstile key={botCheck} action="reservation" onToken={setBotToken} /> : null}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <PrimaryButton type="submit" loading={pending} fullWidth>Rezerviši</PrimaryButton>
      </form>
    </BottomSheet>
  );
}


/** Date, time and party size; the parent puts them in the URL so statuses reload for that slot. */
function SlotPicker({ at, guests, onChange }: { at: string; guests: number; onChange: (at: string, guests: number) => void }) {
  const id = useId();
  const ref = useRef<HTMLFieldSetElement>(null);
  const { date, time } = toSlotInput(at);
  const today = toSlotInput(new Date().toISOString()).date;
  const last = toSlotInput(new Date(Date.now() + RESERVATION_DAYS_AHEAD * 86_400_000).toISOString()).date;
  const input = (name: string) => ref.current?.querySelector<HTMLInputElement>(`[name="${name}"]`) ?? null;

  // Uncontrolled inputs: typing stays smooth while the page reloads statuses for the new slot.
  function commit() {
    const slot = fromSlotInput(input("date")?.value ?? "", input("time")?.value ?? "");
    const people = Number(input("guests")?.value ?? "");
    if (slot && Number.isInteger(people) && people >= 1 && people <= RESERVATION_GUESTS_MAX) onChange(slot, people);
  }

  // Setting .value directly fires no change event, so the stepper commits itself.
  function step(delta: number) {
    const el = input("guests");
    if (!el) return;
    const next = Math.min(RESERVATION_GUESTS_MAX, Math.max(1, (Number(el.value) || 1) + delta));
    if (String(next) === el.value) return;
    el.value = String(next);
    commit();
  }

  const cell = (key: string, icon: ReactNode, label: string, control: ReactNode, className?: string) => (
    <div className={cn("grid gap-1 px-4 py-3 transition-colors focus-within:bg-white/[0.04]", className)}>
      <label htmlFor={`${id}-${key}`} className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-3">
        <span className="[&_svg]:size-3.5" aria-hidden="true">{icon}</span> {label}
      </label>
      {control}
    </div>
  );
  const bare = "w-full min-w-0 bg-transparent text-sm font-medium text-text outline-none";
  const stepBtn = "focus-ring grid size-8 place-items-center rounded-full border border-[var(--warm-line)] text-text-2 transition-colors hover:border-[var(--warm-amber)] hover:text-text disabled:opacity-35";

  return (
    <fieldset ref={ref} className="overflow-hidden rounded-2xl border border-[var(--warm-line)] bg-black/20" onChange={commit}>
      <legend className="sr-only">Termin rezervacije</legend>
      <div className="grid grid-cols-2 divide-x divide-[var(--warm-line)]">
        {cell("date", <Calendar />, "Datum", (
          <input id={`${id}-date`} name="date" type="date" required min={today} max={last} defaultValue={date} className={bare} />
        ))}
        {cell("time", <Clock />, "Vreme", (
          <input id={`${id}-time`} name="time" type="time" required step={900} defaultValue={time} className={bare} />
        ))}
      </div>
      {cell("guests", <Users />, "Gosti", (
        <div className="flex items-center justify-between gap-3">
          <input
            id={`${id}-guests`}
            name="guests"
            type="number"
            required
            min={1}
            max={RESERVATION_GUESTS_MAX}
            defaultValue={guests}
            className={cn(bare, "w-12 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none")}
          />
          <span className="flex items-center gap-2">
            <button type="button" className={stepBtn} onClick={() => step(-1)} disabled={guests <= 1} aria-label="Manje gostiju">
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <button type="button" className={stepBtn} onClick={() => step(1)} disabled={guests >= RESERVATION_GUESTS_MAX} aria-label="Više gostiju">
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        </div>
      ), "border-t border-[var(--warm-line)]")}
    </fieldset>
  );
}
