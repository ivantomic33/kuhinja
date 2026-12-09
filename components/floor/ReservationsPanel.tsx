"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Armchair, CalendarCheck, Clock, Globe, Hourglass, Mail, MessageSquare, Phone, Users } from "lucide-react";
import { StatusChip, type StatusTone } from "@/components/ui/Chip";
import { KpiCard } from "@/components/ui/KpiCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { setReservationMinutes, setReservationsPublic, setReservationStatus, setTableAvailable } from "@/lib/floor/actions";
import {
  RESERVATION_MINUTES_MAX,
  RESERVATION_MINUTES_MIN,
  RESERVATION_STATUS_LABEL,
  TABLE_STATUS_LABEL,
  TABLE_STATUS_TONE,
  toSlotInput,
  type ReservationStatus,
  type TableStatus,
} from "@/lib/floor/layout";

export type OwnerTable = { id: string; name: string; seats: number; status: TableStatus };
export type OwnerReservation = {
  id: string;
  table_name: string;
  email: string;
  phone: string;
  note: string | null;
  status: ReservationStatus;
  starts_at: string;
  ends_at: string;
  guests: number | null;
  created_at: string;
};

type Next = { status: "confirmed" | "rejected" | "done" | "cancelled"; label: string; ok: string; variant: "primary" | "outline" | "ghost" };
const NEXT: Partial<Record<ReservationStatus, Next[]>> = {
  pending: [
    { status: "confirmed", label: "Potvrdi", ok: "Rezervacija je potvrđena, gost je dobio email.", variant: "primary" },
    { status: "rejected", label: "Odbij", ok: "Rezervacija je odbijena, gost je dobio email.", variant: "ghost" },
  ],
  confirmed: [
    { status: "done", label: "Završi", ok: "Rezervacija je završena.", variant: "outline" },
    { status: "cancelled", label: "Otkaži", ok: "Rezervacija je otkazana, gost je dobio email.", variant: "ghost" },
  ],
};

const STATUS_TONE: Record<ReservationStatus, StatusTone> = {
  pending: "warn",
  confirmed: "ok",
  rejected: "bad",
  done: "neutral",
  cancelled: "neutral",
};

type Filter = "upcoming" | "past" | "all";
const FILTERS = [
  { value: "upcoming", label: "Predstojeće" },
  { value: "past", label: "Prošle" },
  { value: "all", label: "Sve" },
] as const;

// Slot date as a short label; noon UTC keeps the venue's calendar day.
const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("sr-Latn", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Owner: what needs attention first (pending requests), then every reservation, tables right now and reservation length. */
export function ReservationsPanel({ tables, reservations, minutes, canEdit, isPublic, publicUrl }: {
  tables: OwnerTable[];
  reservations: OwnerReservation[];
  minutes: number;
  canEdit: boolean;
  isPublic: boolean;
  publicUrl: string;
}) {
  const id = useId();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [now] = useState(() => Date.now());

  const today = toSlotInput(new Date(now).toISOString()).date;
  const active = (r: OwnerReservation) => r.status === "pending" || r.status === "confirmed";
  const upcoming = (r: OwnerReservation) => Date.parse(r.ends_at) > now;
  const soonestFirst = (a: OwnerReservation, b: OwnerReservation) => Date.parse(a.starts_at) - Date.parse(b.starts_at);

  const waiting = reservations.filter((r) => r.status === "pending" && upcoming(r)).sort(soonestFirst);
  const todayCount = reservations.filter((r) => active(r) && toSlotInput(r.starts_at).date === today).length;
  const freeNow = tables.filter((t) => t.status === "free").length;
  // Pending requests have their own card above, so "upcoming" lists the rest.
  const listed =
    filter === "upcoming"
      ? reservations.filter((r) => upcoming(r) && r.status !== "pending").sort(soonestFirst)
      : filter === "past"
        ? reservations.filter((r) => !upcoming(r))
        : reservations;

  function run(action: () => Promise<{ error?: { message: string } } | object>, ok: string) {
    start(async () => {
      const result = await action();
      if ("error" in result && result.error) {
        toast(result.error.message, "danger");
        return;
      }
      toast(ok, "success");
      router.refresh();
    });
  }

  function saveMinutes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get("minutes"));
    run(() => setReservationMinutes({ minutes: value }), "Trajanje rezervacije je sačuvano.");
  }

  const row = (r: OwnerReservation) => (
    <ReservationRow
      key={r.id}
      reservation={r}
      actions={canEdit ? NEXT[r.status] ?? [] : []}
      disabled={pending}
      onAction={(n) => run(() => setReservationStatus({ reservationId: r.id, status: n.status }), n.ok)}
    />
  );

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="Čeka potvrdu" value={waiting.length} icon={<Hourglass />} tone={waiting.length > 0 ? "warn" : "default"} hint="Zahtevi gostiju za potvrdu" />
        <KpiCard label="Danas" value={todayCount} icon={<CalendarCheck />} hint="Potvrđene i na čekanju" />
        <KpiCard label="Slobodno sada" value={freeNow} suffix={`/ ${tables.length}`} icon={<Armchair />} tone={freeNow > 0 ? "ok" : "default"} hint="Stolova u ovom trenutku" />
      </div>

      {waiting.length > 0 ? (
        <section className="tb-cd grid gap-3 border-[var(--warning-line)] p-4" aria-labelledby="res-waiting">
          <h2 id="res-waiting" className="flex items-center gap-2 text-base font-semibold text-text">
            <Hourglass className="size-4 text-warning" aria-hidden="true" /> Čeka potvrdu
            <StatusChip tone="warn">{waiting.length}</StatusChip>
          </h2>
          <ul className="grid gap-2">{waiting.map(row)}</ul>
        </section>
      ) : null}

      <section className="tb-cd fx-spot-border grid gap-4 p-4" aria-labelledby="res-list">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="res-list" className="text-base font-semibold text-text">Rezervacije</h2>
          <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} ariaLabel="Prikaži rezervacije" size="sm" />
        </div>
        {reservations.length === 0 ? (
          <p className="text-sm text-text-2">Još nema rezervacija. Kad gost rezerviše sto, pojaviće se ovde i stići će ti email.</p>
        ) : listed.length === 0 ? (
          <p className="text-sm text-text-2">{filter === "upcoming" ? "Nema predstojećih potvrđenih rezervacija." : "Nema rezervacija za ovaj prikaz."}</p>
        ) : (
          <ul className="grid gap-2">{listed.map(row)}</ul>
        )}
      </section>

      <section className="tb-cd fx-spot-border grid gap-3 p-4" aria-labelledby="res-tables">
        <h2 id="res-tables" className="text-base font-semibold text-text">Stolovi sada</h2>
        {tables.length === 0 ? (
          <p className="text-sm text-text-2">Još nema stolova. Napravi raspored u kartici Raspored.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tables.map((t) => (
              <li key={t.id} className="grid gap-2 rounded-lg border border-border bg-surface p-3">
                <span className="flex items-center justify-between gap-2 text-sm">
                  <strong className="text-text">{t.name}</strong>
                  <span className="flex items-center gap-1 text-xs text-text-2">
                    <Users className="size-3.5" aria-hidden="true" /> {t.seats} mesta
                  </span>
                </span>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <StatusChip tone={TABLE_STATUS_TONE[t.status]} dot>{TABLE_STATUS_LABEL[t.status]}</StatusChip>
                  {canEdit && (t.status === "free" || t.status === "unavailable") ? (
                    <PrimaryButton
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => run(() => setTableAvailable({ tableId: t.id, available: t.status === "unavailable" }), "Sto je ažuriran.")}
                    >
                      {t.status === "unavailable" ? "Označi slobodnim" : "Nije slobodan"}
                    </PrimaryButton>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tb-cd grid gap-3 p-4" aria-labelledby="res-public">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <h2 id="res-public" className="flex items-center gap-2 text-base font-semibold text-text">
              <Globe className="size-4 text-text-3" aria-hidden="true" /> Objavi lokal za rezervacije
            </h2>
            <p id="res-public-hint" className="text-sm text-text-2">
              Gosti mogu da vide tvoj lokal i da rezervišu sto na javnoj stranici. Isključi kad ne želiš da budeš na listi.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className="tp-sw focus-ring shrink-0"
            aria-checked={isPublic}
            aria-labelledby="res-public"
            aria-describedby="res-public-hint"
            aria-busy={pending}
            disabled={!canEdit || pending}
            onClick={() => run(() => setReservationsPublic({ public: !isPublic }), isPublic ? "Lokal je sklonjen sa liste." : "Lokal je objavljen.")}
          />
        </div>
        {isPublic ? (
          <p className="text-sm text-text-2">
            Tvoj link za goste: <a href={publicUrl} className="break-all text-accent underline underline-offset-4">{publicUrl}</a>
          </p>
        ) : null}
      </section>

      <section className="tb-cd grid gap-3 p-4" aria-labelledby="res-length">
        <h2 id="res-length" className="flex items-center gap-2 text-base font-semibold text-text">
          <Clock className="size-4 text-text-3" aria-hidden="true" /> Trajanje rezervacije
        </h2>
        <form className="flex flex-wrap items-end gap-3" onSubmit={saveMinutes}>
          <div className="grid gap-1">
            <label htmlFor={`${id}-minutes`} className="text-sm font-medium text-text-2">Minuta po rezervaciji</label>
            <input
              id={`${id}-minutes`}
              name="minutes"
              type="number"
              required
              min={RESERVATION_MINUTES_MIN}
              max={RESERVATION_MINUTES_MAX}
              step={15}
              defaultValue={minutes}
              disabled={!canEdit}
              className="field-control w-28"
            />
          </div>
          {canEdit ? <PrimaryButton type="submit" size="sm" variant="outline" disabled={pending}>Sačuvaj</PrimaryButton> : null}
        </form>
        <p className="text-sm text-text-2">Toliko dugo je sto zauzet posle početka rezervacije. Gost u tom periodu ne može da rezerviše isti sto.</p>
      </section>
    </div>
  );
}

function ReservationRow({ reservation: r, actions, disabled, onAction }: {
  reservation: OwnerReservation;
  actions: Next[];
  disabled: boolean;
  onAction: (next: Next) => void;
}) {
  const { date, time } = toSlotInput(r.starts_at);
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center">
      <div className="flex shrink-0 items-baseline gap-2 sm:grid sm:w-24 sm:justify-items-center sm:gap-0 sm:rounded-md sm:bg-surface-2 sm:py-2">
        <span className="text-lg font-semibold tabular-nums text-text">{time}</span>
        <span className="text-xs capitalize text-text-2">{dayLabel(date)}</span>
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <strong className="text-text">Sto {r.table_name}</strong>
          <span className="flex items-center gap-1 text-text-2">
            <Users className="size-3.5" aria-hidden="true" /> {r.guests ?? "—"}
            <span className="sr-only">gostiju</span>
          </span>
          <StatusChip tone={STATUS_TONE[r.status]} dot>{RESERVATION_STATUS_LABEL[r.status]}</StatusChip>
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-2">
          <a className="focus-ring inline-flex min-w-0 items-center gap-1.5 break-all hover:text-text" href={`mailto:${r.email}`}>
            <Mail className="size-3.5 shrink-0" aria-hidden="true" /> {r.email}
          </a>
          <a className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap hover:text-text" href={`tel:${r.phone.replace(/[^+0-9]/g, "")}`}>
            <Phone className="size-3.5 shrink-0" aria-hidden="true" /> {r.phone}
          </a>
        </p>
        {r.note ? (
          <p className="flex items-start gap-1.5 break-words text-sm text-text-2">
            <MessageSquare className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {r.note}
          </p>
        ) : null}
      </div>
      {actions.length > 0 ? (
        <div className="flex shrink-0 gap-2 sm:flex-col lg:flex-row">
          {actions.map((n) => (
            <PrimaryButton key={n.status} size="sm" variant={n.variant} disabled={disabled} onClick={() => onAction(n)}>
              {n.label}
            </PrimaryButton>
          ))}
        </div>
      ) : null}
    </li>
  );
}
