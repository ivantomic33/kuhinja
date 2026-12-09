"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Check, Clock3, Repeat2, UserRound } from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { StatusChip } from "@/components/ui/Chip";
import { KpiCard } from "@/components/ui/KpiCard";
import { ScheduleHero } from "./ScheduleHero";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { useToast } from "@/components/ui/Toast";
import { myShiftsSr } from "@/lib/i18n/people-pages";
import { getEntitlements } from "@/lib/plan/entitlements";
import { Badge } from "@/components/ui/Badge";
import { BentoCard } from "@/components/ui/BentoCard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AnimatePresence } from "framer-motion";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import type { ScheduleAction } from "@/lib/schemas/schedule";
import { analyzeWeek, assignmentHours, assignmentTime, dayLong, dayShort, formatHours, shifts as defaultShifts, shortDate, weekDates, weekNumber, type ShiftCatalog } from "@/lib/schedule/math";
import { useShiftCatalog } from "./shift-catalog";
import type { Assignment, Employee, ScheduleRequest, ScheduleWeek } from "@/lib/schedule/types";
import { cn } from "@/lib/utils/cn";

const requestLabels = { slobodan: "Slobodan dan", zamena: "Zamena", promena: "Promena smene" };
const requestActions = { slobodan: "Zatraži slobodan dan", zamena: "Zatraži zamenu" };
const statusLabels = { novo: "Čeka odobrenje", odobreno: "Odobreno", odbijeno: "Odbijeno" };
const statusVariants = { novo: "warning", odobreno: "success", odbijeno: "secondary" } as const;

function showShift(assignment: Assignment | null | undefined, shifts: ShiftCatalog = defaultShifts) {
  if (!assignment) return "—";
  const time = assignmentTime(assignment, shifts);
  return `${shifts[assignment.code].name}${time ? ` · ${time}` : ""}`;
}

function displayRequestDate(date: string, days: string[], full = false) {
  return `${(full ? dayLong : dayShort)[days.indexOf(date)]} ${shortDate(date)}`;
}

export function ScheduleRequests({ requests, dates, pending, onDecide }: {
  requests: ScheduleRequest[];
  dates: string[];
  pending: boolean;
  onDecide: (request: ScheduleRequest, status: "odobreno" | "odbijeno") => void;
}) {
  const shifts = useShiftCatalog();
  return (
    <BentoCard header={<div className="r-panel-head"><h2>Zahtevi <span className="count-pill">{requests.filter((item) => item.status === "novo").length}</span></h2><p>Slobodni dani i zamene od zaposlenih</p></div>}>
      {requests.length === 0 ? <p className="r-empty">Još nema zahteva.</p> : (
        <ul className="r-panel-list">
          {requests.map((request) => {
            const title = request.with_employee_name ? `${request.employee_name} → ${request.with_employee_name}` : request.employee_name;
            const change = request.to_template_code ? ` → ${shifts[request.to_template_code].name} ${shifts[request.to_template_code].time}` : "";
            return (
              <li className="r-req" key={request.id}>
                <span className="r-team-avatar" aria-hidden="true">{title.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                <div className="r-req-copy">
                  <b>{title} <span>{requestLabels[request.type]}</span></b>
                  <p>{displayRequestDate(request.date, dates)} · {request.type === "slobodan" ? "umesto " : ""}{showShift(request.source, shifts)}{change}</p>
                  {request.note ? <q>{request.note}</q> : null}
                </div>
                {request.status === "novo" ? <div className="r-req-actions">
                  <PrimaryButton variant="ghost" size="sm" disabled={pending} onClick={() => onDecide(request, "odbijeno")}>Odbij</PrimaryButton>
                  <PrimaryButton variant="secondary" size="sm" leftIcon={<Check />} disabled={pending} onClick={() => onDecide(request, "odobreno")}>Odobri</PrimaryButton>
                </div> : <Badge appearance="outline" variant={statusVariants[request.status]}>{statusLabels[request.status]}</Badge>}
              </li>
            );
          })}
        </ul>
      )}
    </BentoCard>
  );
}

const myStatusLabels = { novo: myShiftsSr.statusPending, odobreno: myShiftsSr.statusApproved, odbijeno: myShiftsSr.statusDenied };
const myStatusTones = { novo: "warn", odobreno: "ok", odbijeno: "neutral" } as const;
const publishedDate = new Intl.DateTimeFormat("sr-Latn-RS", { day: "2-digit", month: "2-digit", timeZone: "Europe/Belgrade" });

/** Kuvar "Moje smene" (§9.6): own published shifts only; requests on Team+. */
export function MySchedule({ data, employee, nav, onRequest }: {
  data: ScheduleWeek;
  employee?: Employee;
  nav?: ReactNode;
  onRequest: (action: Extract<ScheduleAction, { type: "request" }>) => Promise<void>;
}) {
  const shifts = useShiftCatalog();
  const M = myShiftsSr;
  const { toast } = useToast();
  const [requestType, setRequestType] = useState<keyof typeof requestActions | null>(null);
  const dates = weekDates(data.monday);
  const own = data.publication ? (data.publishedAssignments ?? data.assignments).filter((item) => item.employee_id === employee?.id) : [];
  const { hours, warnings } = analyzeWeek(employee ? [employee] : [], own, data.monday, true, shifts);
  const working = own.filter((item) => assignmentHours(item, shifts) > 0);
  const upcoming = working.filter((item) => item.date >= data.today).sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming[0];
  const mine = data.mode === "employee";
  const canRequest = getEntitlements(data.plan).scheduleRequests;
  const freeDays = dates.filter((date) => !working.some((item) => item.date === date));
  const published = data.publication ? publishedDate.format(new Date(data.publication.publishedAt)).replaceAll(" ", "") : null;
  const nextLabel = next
    ? `${dayShort[dates.indexOf(next.date)]} ${assignmentTime(next, shifts) || shifts[next.code].time || ""}`.trim()
    : M.kpiNextNone;

  return (
    <div className="r-myshifts grid gap-5">
      <ScheduleHero
        id="myshifts-title"
        title={M.title}
        pill={published ? M.published.replace("{date}", published) : null}
        lead={[
          employee ? `${employee.full_name}${employee.role ? ` · ${employee.role}` : ""}` : null,
          `Nedelja ${weekNumber(data.monday)} · ${shortDate(dates[0])}–${shortDate(dates[6])}`,
        ].filter(Boolean).join(" · ")}
        actions={mine ? (canRequest ? <>
          <PrimaryButton className={cn("fx-shine", fx.cta)} disabled={!upcoming.length} leftIcon={<CalendarDays />} onClick={() => setRequestType("slobodan")}>{M.askDayOff}</PrimaryButton>
          <PrimaryButton variant="outline" disabled={!upcoming.length || !data.coworkers.length} leftIcon={<Repeat2 />} onClick={() => setRequestType("zamena")}>{M.askSwap}</PrimaryButton>
        </> : <>
          <PrimaryButton variant="outline" disabled leftIcon={<CalendarDays />}>{M.askDayOff} <LockChip plan="business" /></PrimaryButton>
          <PrimaryButton variant="outline" disabled leftIcon={<Repeat2 />}>{M.askSwap} <LockChip plan="business" /></PrimaryButton>
        </>) : undefined}
      />
      <div className={cn("r-kpis r-kpis-3", fx.kpis)}>
        <KpiCard label={M.kpiHours} value={formatHours(hours)} suffix="h" icon={<Clock3 />} hint={M.kpiHoursHint.replace("{n}", String(working.length))} />
        <KpiCard label={M.kpiNext} value={nextLabel} tone={next ? "default" : "muted"} icon={<CalendarDays />} hint={next ? shifts[next.code].name : undefined} />
        <KpiCard label={M.kpiFree} value={freeDays.length} icon={<UserRound />} hint={freeDays.map((date) => dayShort[dates.indexOf(date)]).join(", ") || undefined} />
      </div>
      <section data-spotlight className="tp-card tb-cd fx-spot-border r-my-card" aria-label={`Nedelja ${weekNumber(data.monday)}`}>
        {nav ?? <div className="r-panel-head r-my-head"><h2>Nedelja {weekNumber(data.monday)}</h2><span className="r-my-hint">{M.onlyMine}</span></div>}
        <ol className="r-myweek r-myweek-7">
          {dates.map((date, day) => {
            const assignment = own.find((item) => item.date === date);
            const worked = assignment ? assignmentHours(assignment, shifts) : 0;
            const messages = warnings.filter((warning) => warning.employeeId === employee?.id)
              .flatMap((warning) => (warning.cellMessages ?? []).filter((message) => message.day === day)
                .map((message) => ({ ...message, level: warning.level, id: warning.id })));
            const isToday = date === data.today;
            return <li className={cn("r-myday", isToday && "today")} key={date} aria-current={isToday ? "date" : undefined}>
              <span className="r-myday-h"><b>{dayShort[day]}{isToday ? ` ${M.today}` : ""}</b><span>{shortDate(date)}</span></span>
              {assignment && worked > 0
                ? <span className={cn("r-cell", shifts[assignment.code].className)}>
                    <span className="n">{shifts[assignment.code].name}</span>
                    {assignmentTime(assignment, shifts) ? <span className="t">{assignmentTime(assignment, shifts)}</span> : null}
                    <span className="sr-only">{`${formatHours(worked)} h`}</span>
                  </span>
                : <span className="r-myday-off">{assignment ? showShift(assignment, shifts) : M.dayOff}</span>}
              {messages.map((message) => <small className={cn("r-mywarn", message.level)} key={message.id}>{message.text}</small>)}
            </li>;
          })}
        </ol>
      </section>
      {mine && !canRequest ? (
        <section className="tp-upsell" aria-label={M.upsellTitle}>
          <div className="tp-upsell-text"><b>{M.upsellTitle}<LockChip plan="business" /></b><small>{M.upsellText}</small></div>
          <PrimaryButton variant="outline" onClick={() => toast(M.askBossToast)}>{M.askBoss}</PrimaryButton>
        </section>
      ) : null}
      {mine && data.notifications.length ? <ul className="r-notifications" aria-live="polite">
        {data.notifications.map((item) => <li key={item.id}>
          <Badge appearance="outline" variant={item.kind === "odbijeno" ? "secondary" : "success"}>{item.kind === "published" ? "Raspored objavljen" : myStatusLabels[item.kind]}</Badge>
          {item.monday !== data.monday ? <Link className="text-accent" href={`/raspored?${new URLSearchParams({ lokal: data.venue.id, nedelja: item.monday })}`}>Nedelja {weekNumber(item.monday)}</Link> : null}
          <span>{new Intl.DateTimeFormat("sr-Latn-RS", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Belgrade" }).format(new Date(item.created_at))}</span>
        </li>)}
      </ul> : null}
      {canRequest ? <section className="tp-card">
        <div className="r-panel-head"><h2>{M.myRequests} <span className="count-pill">{data.requests.length}</span></h2></div>
        {data.requests.length ? <ul className="r-panel-list">
          {data.requests.map((request) => <li className="r-myreq" key={request.id}>
            <span><b>{requestLabels[request.type]}{request.with_employee_name ? ` sa ${request.with_employee_name.split(/\s+/)[0]}` : ""} · {displayRequestDate(request.date, dates)}</b><small>Poslato {shortDate(request.created_at.slice(0, 10))}{request.note ? ` · ${request.note}` : ""}</small></span>
            <StatusChip tone={myStatusTones[request.status]}>{myStatusLabels[request.status]}</StatusChip>
          </li>)}
        </ul> : <p className="r-empty">{M.noRequests}</p>}
      </section> : null}
      <AnimatePresence>
        {requestType ? <RequestSheet type={requestType} dates={dates} upcoming={upcoming} coworkers={data.coworkers} onSave={onRequest} onClose={() => setRequestType(null)} /> : null}
      </AnimatePresence>
    </div>
  );
}

function RequestSheet({ type, dates, upcoming, coworkers, onSave, onClose }: {
  type: keyof typeof requestActions;
  dates: string[];
  upcoming: Assignment[];
  coworkers: ScheduleWeek["coworkers"];
  onSave: (action: Extract<ScheduleAction, { type: "request" }>) => Promise<void>;
  onClose: () => void;
}) {
  const shifts = useShiftCatalog();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const fieldId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await onSave({ type: "request", requestType: type, date: String(form.get("day")),
        with_employee_id: type === "zamena" ? String(form.get("coworker")) : null,
        note: String(form.get("note") ?? "") });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Zahtev nije poslat.");
    } finally {
      setPending(false);
    }
  }

  return <BottomSheet open title={requestActions[type]} description="Šef dobija zahtev i odobrava jednim klikom." onClose={() => { if (!pending) onClose(); }}>
    <form className="r-form" aria-describedby={error ? `${fieldId}-error` : undefined} onSubmit={(event) => void submit(event)}>
      <fieldset className="r-form"><legend className="rp-label">Koji dan</legend>
        {upcoming.map((shift, index) => <label htmlFor={`${fieldId}-${shift.date}`} className="r-pick" key={shift.date}>
          <input id={`${fieldId}-${shift.date}`} type="radio" name="day" value={shift.date} defaultChecked={index === 0} required />
          <span><b>{displayRequestDate(shift.date, dates, true)}</b><small>{showShift(shift, shifts)}</small></span>
        </label>)}
      </fieldset>
      {type === "zamena" ? <label htmlFor={`${fieldId}-coworker`}>Ko te menja<select id={`${fieldId}-coworker`} className="field-control" name="coworker" required>
        {coworkers.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
      </select></label> : null}
      <label htmlFor={`${fieldId}-note`}>Poruka šefu (nije obavezno)<textarea id={`${fieldId}-note`} className="field-control" name="note" placeholder="npr. porodična obaveza" maxLength={500} /></label>
      {error ? <p id={`${fieldId}-error`} role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="r-form-actions"><PrimaryButton variant="ghost" disabled={pending} onClick={onClose}>Otkaži</PrimaryButton>
        <PrimaryButton type="submit" loading={pending}>Pošalji zahtev</PrimaryButton></div>
    </form>
  </BottomSheet>;
}
