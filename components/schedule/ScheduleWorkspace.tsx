"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy, CreditCard, FileText, Lock, MapPin, MoreHorizontal, Percent, Plus, Printer, Send, Share2, UserRound, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AnimatePresence } from "framer-motion";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { LockChip } from "@/components/plan/LockChip";
import { StatusChip } from "@/components/ui/Chip";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { ScheduleHero, SchedulePage } from "./ScheduleHero";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { myShiftsSr, schedulePageSr } from "@/lib/i18n/people-pages";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, hasMinPlan, planDisplayName, type PlanId } from "@/lib/plan/entitlements";
import { loadScheduleReport, updateSchedule, updateShiftTimes } from "@/lib/schedule/actions";
import type { ScheduleAction } from "@/lib/schemas/schedule";
import { scheduleSharePath } from "@/lib/schedule/exports-preview";
import { printSchedule } from "@/lib/schedule/exports-print";
import { addDays, analyzeWeek, formatHours, shiftCatalog, shortDate, weekNumber, weekStart, type ScheduleWarning } from "@/lib/schedule/math";
import type { Assignment, Employee, ScheduleWeek } from "@/lib/schedule/types";
import { cn } from "@/lib/utils/cn";
import { ScheduleGrid, ScheduleLegend } from "./ScheduleGrid";
import { MySchedule, ScheduleRequests } from "./ScheduleTeam";
import { ShiftTemplatesSheet } from "./ShiftTemplatesSheet";
import { ShiftCatalogContext } from "./shift-catalog";
import "./schedule-workspace.css";
import { formatDin } from "@/lib/utils/format";

const todayTime = new Intl.DateTimeFormat("sr-Latn-RS", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade" });
const publishDate = new Intl.DateTimeFormat("sr-Latn-RS", { day: "2-digit", month: "2-digit", timeZone: "Europe/Belgrade" });
const avgHours = new Intl.NumberFormat("sr-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct1 = new Intl.NumberFormat("sr-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const copy = sr.listStates.schedule;

type Dialog = { type: "employee"; employee?: Employee } | { type: "location" } | { type: "templates" };

function scheduleHref(location: string, week: string) {
  return `/raspored?${new URLSearchParams({ lokal: location, nedelja: week })}`;
}

function ScheduleMenu({ label, icon, children }: { label: ReactNode; icon: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return <details className="r-menu" ref={menu} onKeyDown={(event) => {
    if (event.key === "Escape") { menu.current?.removeAttribute("open"); menu.current?.querySelector("summary")?.focus(); }
  }}>
    <summary className="r-outline-link">{icon}{label}</summary>
    <div className="r-menu-body" onClick={(event) => {
      if ((event.target as HTMLElement).closest("button,a")) {
        menu.current?.removeAttribute("open");
        menu.current?.querySelector("summary")?.focus();
      }
    }}>{children}</div>
  </details>;
}

function WeekNavigation({ data, move, mine, showMine }: {
  data: ScheduleWeek; move: (monday: string) => void;
  mine: boolean; showMine: (mine: boolean) => void;
}) {
  const current = weekStart(data.today);
  return <div className="r-toolbar">
    <div className="r-weeknav">
      <button type="button" className="icon-btn bordered" aria-label="Prethodna nedelja" onClick={() => move(addDays(data.monday, -7))}>
        <ChevronLeft size={19} aria-hidden="true" />
      </button>
      <span className="r-week-label"><b>Nedelja {weekNumber(data.monday)}</b><span>· {shortDate(data.monday)}–{shortDate(addDays(data.monday, 6))}</span></span>
      <button type="button" className="icon-btn bordered" aria-label="Sledeća nedelja" onClick={() => move(addDays(data.monday, 7))}>
        <ChevronRight size={19} aria-hidden="true" />
      </button>
      <PrimaryButton variant="ghost" size="sm" disabled={data.monday === current} onClick={() => move(current)}>Danas</PrimaryButton>
    </div>
    <div className="r-tool-right">
      {!mine ? <ScheduleLegend /> : <span className="r-my-hint">{myShiftsSr.onlyMine}</span>}
      {data.mode === "owner" && mine ? <SegmentedControl ariaLabel="Prikaz rasporeda" value={mine ? "mine" : "boss"} onChange={(mode) => showMine(mode === "mine")}
        options={[
          { value: "boss", label: "Šef", icon: <Users size={16} aria-hidden="true" /> },
          { value: "mine", label: "Moje smene", icon: getEntitlements(data.plan).scheduleRequests ? <UserRound size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" /> },
        ]} /> : null}
    </div>
  </div>;
}

export function ScheduleWorkspace({ data, weekSales = null }: { data: ScheduleWeek; weekSales?: number | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [preview, setPreview] = useState(false);
  const [previewEmployeeId, setPreviewEmployeeId] = useState("");
  const previewEmployeeFieldId = useId();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [focus, setFocus] = useState<{ day: number; employeeId?: string; gap?: "j" | "p"; stamp: number }>();
  const [busy, setBusy] = useState(false);
  const [exportDialog, setExportDialog] = useState<ReactNode>(null);
  const flags = getEntitlements(data.plan);
  const pro = flags.scheduleInsights;
  const team = flags.scheduleRequests;
  const business = hasMinPlan(data.plan, "business");
  const month = `${data.today.slice(0, 7)}-01`;
  const mine = data.mode === "employee" || (preview && team);
  const employee = data.employees.find((person) => person.id === previewEmployeeId) ?? data.employees[0];
  const catalog = useMemo(() => shiftCatalog(data.shiftTimes), [data.shiftTimes]);
  const analysis = useMemo(() => mine ? null : analyzeWeek(data.employees, data.assignments, data.monday, pro, catalog),
    [mine, data.employees, data.assignments, data.monday, pro, catalog]);
  const warningCount = analysis?.warnings.length ?? 0;
  // First run: the owner sets their own shift hours before building a schedule (no fixed 07–15).
  const needsShiftTimes = data.mode === "owner" && !data.shiftTimes && !data.assignments.length && !data.publication;

  async function mutate(action: ScheduleAction) {
    const result = await updateSchedule(data.venue.id, data.monday, action);
    if ("error" in result) throw new Error(result.error.message);
    return result.data;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try { await task(); }
    catch (error) { toast(error instanceof Error ? error.message : "Došlo je do greške.", "danger"); }
    finally { setBusy(false); }
  }

  function upsell(feature: string, plan: PlanId) {
    toast(`${feature}: dostupno od ${planDisplayName(plan)} plana`, { tone: "warning", action: { label: "Planovi", onClick: () => router.push("/premium") } });
  }

  function move(week: string, location = data.venue.id) {
    setFocus(undefined);
    router.push(scheduleHref(location, week), { scroll: false });
  }

  function focusWarning(warning: ScheduleWarning) {
    setFocus({ day: warning.day, employeeId: warning.employeeId, gap: warning.gap, stamp: Date.now() });
  }

  function copyWeek() {
    void run(async () => {
      const { token } = await mutate({ type: "copy" });
      toast(schedulePageSr.copied, {
        action: token ? { label: "Poništi", onClick: () => void run(async () => { await mutate({ type: "undo", token }); }) } : undefined,
      });
    });
  }

  function publish() {
    void run(async () => {
      const { notified } = await mutate({ type: "publish" });
      toast(`Raspored objavljen${pro && warningCount ? ` uz ${warningCount} upozorenja` : ""} · ${notified ?? 0} zaposlenih obavešteno`, pro && warningCount ? "warning" : "success");
    });
  }

  function openShare() {
    void run(async () => {
      const [{ ScheduleShare }, { token, preview }] = await Promise.all([
        import("./ScheduleShare"),
        mutate({ type: "share" }),
      ]);
      if (!token || !preview) throw new Error("Link nije napravljen. Pokušaj ponovo.");
      const url = `${window.location.origin}${scheduleSharePath(preview.venueName, preview.monday, token)}`;
      setExportDialog(<ScheduleShare key="share" open onClose={() => setExportDialog(null)} url={url} schedule={{ ...preview, shiftTimes: data.shiftTimes ?? null }} />);
    });
  }

  function openReport() {
    if (!business) { upsell("Mesečni izveštaj sati", "business"); return; }
    void run(async () => {
      const [{ ScheduleReport }, reportResult] = await Promise.all([
        import("./ScheduleReport"),
        loadScheduleReport(data.venue.id, month),
      ]);
      if ("error" in reportResult) throw new Error(reportResult.error.message);
      setExportDialog(
        <ScheduleReport
          key="report"
          open
          onClose={() => setExportDialog(null)}
          venueName={data.venue.name}
          month={month}
          {...reportResult.data}
        />
      );
    });
  }

  function printWeek() {
    const printed = printSchedule({
      venueName: data.venue.name,
      monday: data.monday,
      employees: data.employees.map(({ id, full_name }) => {
        const names = full_name.trim().split(/\s+/);
        return { id, full_name: names.length > 1 ? `${names[0]} ${names.at(-1)?.[0]}.` : names[0] };
      }),
      assignments: data.assignments,
      shiftTimes: data.shiftTimes ?? null,
    });
    if (!printed) toast("Štampa nije dostupna.", "danger");
  }

  async function saveAssignment(assignment: Assignment | null, employeeId: string, date: string) {
    await mutate({ type: "assignment", employee_id: employeeId, date, code: assignment?.code ?? null,
      custom_start: assignment?.custom_start?.slice(0, 5) ?? null, custom_end: assignment?.custom_end?.slice(0, 5) ?? null });
  }

  function showMine(show: boolean) {
    if (show && !team) upsell(schedulePageSr.employeeView, "business"); else setPreview(show);
  }
  const publication = data.publication ? new Date(data.publication.publishedAt) : null;
  const weekNav = <WeekNavigation data={data} move={move} mine={mine} showMine={showMine} />;

  const P = schedulePageSr;
  const weekLead = P.lead
    .replace("{w}", String(weekNumber(data.monday)))
    .replace("{from}", shortDate(data.monday))
    .replace("{to}", `${shortDate(addDays(data.monday, 6))}${data.monday.slice(0, 4)}.`);
  const gapCount = analysis?.warnings.filter((warning) => warning.tag === "Rupa").length ?? 0;
  const restCount = analysis?.warnings.filter((warning) => warning.tag === "Odmor < 11 h").length ?? 0;
  const laborShare = pro && analysis && weekSales && weekSales > 0 ? (analysis.cost / weekSales) * 100 : null;
  const warningsRef = useRef<HTMLDetailsElement>(null);

  async function saveShiftTimes(times: NonNullable<ScheduleWeek["shiftTimes"]>) {
    const result = await updateShiftTimes(data.venue.id, times);
    if ("error" in result) throw new Error(result.error.message);
    toast("Šabloni smena su sačuvani", "success");
    router.refresh();
  }

  return <ShiftCatalogContext value={catalog}><section className="screen r-screen" id="s-raspored">
    <SchedulePage className="r-root">
      {!mine ? <ScheduleHero
        title={P.title}
        pill={data.employees.length ? publication
          ? P.published.replace("{date}", publishDate.format(publication).replaceAll(" ", "")).replace("{time}", todayTime.format(publication))
          : P.draft : null}
        lead={data.employees.length ? `${weekLead} · ${P.employees.replace("{n}", String(data.employees.length))}` : P.emptyLead}
        actions={<>
          {/* No team yet: the empty card's "Dodaj zaposlenog" is the one solid button (M README). */}
          {data.employees.length ? <PrimaryButton className={cn("r-publish fx-shine", fx.cta)} leftIcon={<Send aria-hidden="true" />} disabled={busy} onClick={publish}>{P.publish}</PrimaryButton> : null}
          {business ? <div className="r-loc-btn"><ScheduleMenu label={<>{data.venue.name}<ChevronDown size={15} aria-hidden="true" /></>} icon={<MapPin size={17} aria-hidden="true" />}>
            {data.locations.map((location) => <button type="button" key={location.id} onClick={() => {
              move(data.monday, location.id); toast(`Lokal: ${location.name}`);
            }}><MapPin size={15} aria-hidden="true" /><span>{location.name}<small>{location.employeeCount} zap.</small></span>{location.id === data.venue.id ? "✓" : null}</button>)}
            <hr /><button type="button" onClick={() => setDialog({ type: "location" })}><Plus size={16} /> Dodaj lokal</button>
          </ScheduleMenu></div> : null}
          <PrimaryButton variant="outline" className="hide-m" leftIcon={<Copy aria-hidden="true" />} disabled={busy} onClick={copyWeek}>{P.copyWeek}</PrimaryButton>
          <PrimaryButton
            variant="outline"
            aria-label={P.share}
            aria-disabled={busy || undefined}
            leftIcon={<Share2 aria-hidden="true" />}
            onClick={() => { if (!busy) openShare(); }}
          >
            <span className="r-share-label">{P.share}</span>
          </PrimaryButton>
          <ScheduleMenu label={P.more} icon={<MoreHorizontal size={18} aria-hidden="true" />}>
            <button type="button" onClick={printWeek}><Printer size={16} /> Štampaj / PDF</button>
            <hr /><button type="button" disabled={busy} onClick={openReport}><FileText size={16} /> Mesečni izveštaj sati {!business ? <Locked plan="Business" /> : null}</button>
            <button type="button" onClick={() => setDialog({ type: "templates" })}><Clock3 size={16} /> Šabloni smena</button>
            {data.mode === "owner" ? <button type="button" onClick={() => showMine(true)}>{team ? <UserRound size={16} /> : <Lock size={16} />} {P.employeeView}</button> : null}
          </ScheduleMenu>
        </>}
      /> : null}

      {!analysis ? <>
        {preview && data.mode === "owner" && data.employees.length > 1 ? <label htmlFor={previewEmployeeFieldId} className="r-preview-select">Zaposleni <select id={previewEmployeeFieldId} className="field-control" value={employee?.id} onChange={(event) => setPreviewEmployeeId(event.target.value)}>
          {data.employees.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
        </select></label> : null}
        <MySchedule key={`${employee?.id}:${data.monday}`} data={data.mode === "employee" ? data : { ...data, requests: data.requests.filter((item) => item.employee_id === employee?.id) }} employee={employee} nav={weekNav} onRequest={async (action) => { await mutate(action); toast(myShiftsSr.sent); }} />
      </> : <>
        {/* KPI strip stays in the empty state too (Ivan, 01.12.: same card layout without data). */}
        <div className="r-kpi-slot"><div className={cn("r-kpis", fx.kpis)}>
          <KpiCard label={P.kpiHours} value={formatHours(analysis.hours)} suffix="h" icon={<Clock3 />} hint={P.kpiHoursHint.replace("{n}", String(data.employees.length)).replace("{x}", avgHours.format(data.employees.length ? analysis.hours / data.employees.length : 0))} />
          {pro
            ? <KpiCard label={P.kpiCost} value={formatDin(analysis.cost)} suffix="din" icon={<CreditCard />} hint={P.kpiCostHint} />
            : <KpiCard label={P.kpiCost} value={P.kpiCostLocked} tone="muted" icon={<CreditCard />} hint={<LockChip plan="pro" />} />}
          {pro
            ? laborShare != null
              ? <KpiCard label={P.kpiShare} value={pct1.format(laborShare)} suffix="%" icon={<Percent />} hint={P.kpiShareHint} />
              : <KpiCard label={P.kpiShare} value={P.kpiShareNoSales} tone="muted" icon={<Percent />} />
            : <KpiCard label={P.kpiShare} value={P.kpiShareLocked} tone="muted" icon={<Percent />} hint={<LockChip plan="pro" />} />}
          {pro
            ? <KpiCard label={P.kpiWarnings} value={warningCount} tone={warningCount ? "warn" : "default"} icon={<AlertTriangle />}
                hint={<>{P.kpiWarningsHint.replace("{a}", String(gapCount)).replace("{b}", String(restCount))}{warningCount ? <> · <button type="button" className="r-hl" onClick={() => {
                  const el = warningsRef.current; if (!el) return; el.open = true; el.scrollIntoView({ behavior: "smooth", block: "center" });
                }}>{P.kpiWarningsShow}</button></> : null}</>} />
            : <KpiCard label={P.kpiWarnings} value={P.kpiWarningsLocked} tone="muted" icon={<AlertTriangle />} hint={<LockChip plan="pro" />} />}
        </div></div>

        <div data-spotlight className="r-week-card tb-cd fx-spot-border">
          {weekNav}
          {needsShiftTimes ? <div className="r-setup" role="region" aria-labelledby="r-setup-title">
            <span className="r-setup-ic" aria-hidden="true"><Clock3 /></span>
            <h2 id="r-setup-title">Prvo podesi radno vreme smena</h2>
            <p>Pre prvog rasporeda upiši kako kod tebe izgledaju smene: kada počinje i završava se jutarnja, popodnevna, noćna i dupla. Sati i trošak se računaju po tim vremenima.</p>
            <ol className="r-setup-steps">
              <li className="is-current"><b>1</b> Radno vreme smena</li>
              <li><b>2</b> Zaposleni</li>
              <li><b>3</b> Raspored nedelje</li>
            </ol>
            <PrimaryButton className={cn("fx-shine", fx.cta)} leftIcon={<Clock3 aria-hidden="true" />} onClick={() => setDialog({ type: "templates" })}>Podesi smene</PrimaryButton>
          </div>
          : !data.employees.length ? <EmptyState icon={<Users />} title={P.emptyTitle} description={P.emptyText}
            actionLabel={P.addEmployee} onAction={() => setDialog({ type: "employee" })} />
            : !data.assignments.length ? <EmptyState icon={<CalendarDays />} title={copy.emptyWeek}
                action={<PrimaryButton variant="outline" disabled={busy} onClick={copyWeek}>{copy.copyWeek}</PrimaryButton>} />
            : null}
          {data.employees.length > 0 && !needsShiftTimes ? <ScheduleGrid monday={data.monday} today={data.today} employees={data.employees} assignments={data.assignments} analysis={analysis} showPro={pro}
            onAddEmployee={() => setDialog({ type: "employee" })} onEditEmployee={(employee) => setDialog({ type: "employee", employee })}
            onSave={saveAssignment} focus={focus} /> : null}
        </div>

        <div className="r-bottom">
          {pro && data.employees.length ? <details data-spotlight className="tp-card tb-cd fx-spot-border r-warns" ref={warningsRef}>
            <summary><h2><span className="tb-ic" aria-hidden="true"><AlertTriangle /></span> {P.warningsTitle} <span className="count-pill">{warningCount}</span></h2><span className="r-warns-note">{P.warningsNote}<ChevronDown size={16} aria-hidden="true" /></span></summary>
            {warningCount ? <ul className="r-panel-list">{analysis.warnings.map((warning) => <li key={warning.id}>
              <button type="button" className={cn("r-witem", warning.level)} onClick={() => focusWarning(warning)}>
                <AlertTriangle size={19} aria-hidden="true" /><span><b>{warning.title}</b><small>{warning.text}</small></span><StatusChip tone={warning.level === "danger" ? "bad" : "warn"}>{warning.tag}</StatusChip>
              </button></li>)}</ul> : <p className="r-empty">{P.warningsNone}</p>}
          </details> : null}
          {team ? <ScheduleRequests requests={data.requests} dates={Array.from({ length: 7 }, (_, day) => addDays(data.monday, day))} pending={busy}
            onDecide={(request, status) => void run(async () => { await mutate({ type: "decide", id: request.id, status });
              toast(`${status === "odobreno" ? "Odobreno" : "Odbijeno"} · ${request.employee_name.split(/\s+/)[0]} je obavešten`); })} />
            : !data.employees.length ? null
            : pro
              ? <UsageStrip label={P.upsellTeamTitle} title={P.upsellTeamTitle} text={P.upsellTeamText} unlockPlan="business" showMeter={false} />
              : <UsageStrip label={P.upsellProTitle} title={P.upsellProTitle} text={P.upsellProText} unlockPlan="pro" showMeter={false} />}
        </div>
      </>}
      <AnimatePresence>
        {dialog?.type === "templates" ? <ShiftTemplatesSheet key="templates" times={data.shiftTimes} editable={data.mode === "owner"} setup={needsShiftTimes}
          onSave={saveShiftTimes} onClose={() => setDialog(null)} /> : dialog ? <ScheduleSetupSheet key="setup" dialog={dialog} pro={pro} team={team} onClose={() => setDialog(null)}
          onSave={async (action) => { const { id } = await mutate(action); if (action.type === "location" && id) move(data.monday, id); }} /> : null}
      </AnimatePresence>
      <AnimatePresence>{exportDialog}</AnimatePresence>
    </SchedulePage>
  </section></ShiftCatalogContext>;
}

function Locked({ plan }: { plan: string }) {
  return <span className="mm-lock"><Lock size={12} aria-hidden="true" /> {plan}</span>;
}

function ScheduleSetupSheet({ dialog, pro, team, onClose, onSave }: {
  dialog: Exclude<Dialog, { type: "templates" }>; pro: boolean; team: boolean; onClose: () => void;
  onSave: (action: Extract<ScheduleAction, { type: "employee" | "location" }>) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fieldId = useId();
  const employee = dialog.type === "employee" ? dialog.employee : undefined;
  const title = dialog.type === "location" ? "Dodaj lokal" : employee ? "Izmeni zaposlenog" : "Dodaj zaposlenog";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const rate = form.get("rate");
    setError(""); setSaving(true);
    try {
      if (dialog.type === "location") await onSave({ type: "location", name: String(form.get("name")) });
      else await onSave({ type: "employee", id: employee?.id, full_name: String(form.get("name")), role: String(form.get("role")),
        hourly_rate_rsd: rate ? Number(rate) : null, login_email: form.get("email") ? String(form.get("email")) : null });
      onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Promena nije sačuvana. Pokušaj ponovo."); }
    finally { setSaving(false); }
  }

  return <BottomSheet open title={title} onClose={() => { if (!saving) onClose(); }}>
    <form className="r-form" aria-describedby={error ? `${fieldId}-error` : undefined} onSubmit={(event) => void submit(event)}>
      <label htmlFor={`${fieldId}-name`}>{dialog.type === "location" ? "Naziv lokala" : "Ime i prezime"}<input id={`${fieldId}-name`} className="field-control" name="name" required maxLength={120} defaultValue={employee?.full_name} /></label>
      {dialog.type === "employee" ? <>
        <label htmlFor={`${fieldId}-role`}>Uloga<input id={`${fieldId}-role`} className="field-control" name="role" required maxLength={100} defaultValue={employee?.role} /></label>
        {pro ? <label htmlFor={`${fieldId}-rate`}>Satnica (din/h)<input id={`${fieldId}-rate`} className="field-control" name="rate" type="number" min="0" max="99999999" step="0.01" defaultValue={employee?.hourly_rate_rsd ?? undefined} /></label> : null}
        {team ? <label htmlFor={`${fieldId}-email`}>Imejl za prijavu<input id={`${fieldId}-email`} className="field-control" name="email" type="email" maxLength={254} defaultValue={employee?.login_email ?? undefined} /></label> : null}
      </> : null}
      {error ? <p id={`${fieldId}-error`} role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="r-form-actions"><PrimaryButton variant="ghost" disabled={saving} onClick={onClose}>Otkaži</PrimaryButton><PrimaryButton type="submit" loading={saving}>Sačuvaj</PrimaryButton></div>
    </form>
  </BottomSheet>;
}
