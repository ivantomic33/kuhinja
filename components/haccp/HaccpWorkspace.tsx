"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CircleCheck,
  Download,
  Flame,
  Refrigerator,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Thermometer,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard } from "@/components/ui/KpiCard";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { addHaccpEntry } from "@/lib/haccp/actions";
import {
  HACCP_CLEANING_AREAS,
  HACCP_PLAN,
  haccpCcp,
  isOutOfRange,
  type HaccpPointType,
} from "@/lib/haccp/limits";
import { belgradeDateString } from "@/lib/waste/period";
import { cn } from "@/lib/utils/cn";
import "@/components/ui/workspace.css";

/** HACCP hero, shared with the locked and error views in app/(app)/haccp/page.tsx. */
export function HaccpHero({ lead, pill }: { lead: string; pill?: string }) {
  return (
    <WorkspaceHero
      id="haccp-title"
      title="Bezbednost hrane"
      pill={pill}
      lead={lead}
      icon={<ShieldCheck />}
      orbit={[<Thermometer key="t" />, <Snowflake key="s" />, <Sparkles key="c" />]}
    />
  );
}

/** Page wrapper with the cursor glow and glass cards. */
export function HaccpPage({ children }: { children: ReactNode }) {
  return <SpotlightGroup className={cn("ws-page", styles.page)}>{children}</SpotlightGroup>;
}

export type HaccpListEntry = {
  id: string;
  kind: "temperature" | "cleaning";
  pointType: HaccpPointType | null;
  point: string;
  temperatureC: number | null;
  correctiveAction: string | null;
  note: string | null;
  createdByName: string;
  createdAt: string;
};

type Props = {
  workspaceId: string | null;
  workspaceName: string;
  from: string;
  to: string;
  entries: HaccpListEntry[];
};

type Kind = "temperature" | "cleaning";

const KIND_OPTIONS = [
  { value: "temperature", label: "Temperatura" },
  { value: "cleaning", label: "Čišćenje" },
] as const;

const CCP_ICON: Record<HaccpPointType, ReactNode> = {
  hladnjak: <Refrigerator />,
  zamrzivac: <Snowflake />,
  toplo: <Flame />,
  termicka: <Thermometer />,
};

const timeFormat = new Intl.DateTimeFormat("sr-Latn", { timeZone: "Europe/Belgrade", timeStyle: "short" });
const shortDateFormat = new Intl.DateTimeFormat("sr-Latn", { timeZone: "Europe/Belgrade", dateStyle: "short" });
const dayFormat =new Intl.DateTimeFormat("sr-Latn", {
  timeZone: "Europe/Belgrade",
  weekday: "long",
  day: "numeric",
  month: "long",
});

const fieldLabel = "text-sm font-medium text-text-2";

function parseTemp(text: string): number | null {
  const value = Number(text.trim().replace(",", ".").replace("−", "-"));
  return text.trim() === "" || !Number.isFinite(value) ? null : Math.round(value * 10) / 10;
}

function formatTemp(value: number): string {
  return `${value.toFixed(1).replace(".", ",")} °C`;
}

function entryAlert(entry: HaccpListEntry): boolean {
  return entry.pointType !== null && entry.temperatureC !== null && isOutOfRange(entry.pointType, entry.temperatureC);
}

export function HaccpWorkspace({ workspaceId, workspaceName, from, to, entries }: Props) {
  const id = useId();
  const router = useRouter();
  const { toast } = useToast();
  const [kind, setKind] = useState<Kind>("temperature");
  const [pointType, setPointType] = useState<HaccpPointType>("hladnjak");
  const [point, setPoint] = useState("");
  const [tempText, setTempText] = useState("");
  const [corrective, setCorrective] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportFrom, setExportFrom] = useState(from);
  const [exportTo, setExportTo] = useState(to);

  const ccp = haccpCcp(pointType);
  const temperature = parseTemp(tempText);
  const outOfRange = kind === "temperature" && temperature !== null && isOutOfRange(pointType, temperature);

  const { knownPoints, days, todayReadings, alerts, lastCleaning } = useMemo(() => {
    const today = belgradeDateString();
    const yesterday = belgradeDateString(new Date(Date.now() - 86_400_000));
    const byDay = new Map<string, HaccpListEntry[]>();
    for (const entry of entries) {
      const key = belgradeDateString(new Date(entry.createdAt));
      byDay.set(key, [...(byDay.get(key) ?? []), entry]);
    }
    const temps = entries.filter((e) => e.kind === "temperature");
    return {
      knownPoints: [...new Set(temps.map((e) => e.point))],
      days: [...byDay].map(([key, list]) => ({
        key,
        label: key === today ? "Danas" : key === yesterday ? "Juče" : dayFormat.format(new Date(list[0].createdAt)),
        list,
      })),
      todayReadings: temps.filter((e) => belgradeDateString(new Date(e.createdAt)) === today).length,
      alerts: temps.filter(entryAlert).length,
      lastCleaning: entries.find((e) => e.kind === "cleaning") ?? null,
    };
  }, [entries]);

  if (!workspaceId) {
    return (
      <HaccpPage>
        <HaccpHero lead="Evidencija za sanitarnu inspekciju" />
        <p className="text-sm text-text-2">Nema aktivnog radnog prostora.</p>
      </HaccpPage>
    );
  }

  const exportHref = `/api/haccp/export?${new URLSearchParams({ from: exportFrom, to: exportTo, workspaceId })}`;

  async function save() {
    setError(null);
    if (kind === "temperature" && temperature === null) {
      setError("Upiši izmerenu temperaturu.");
      return;
    }
    if (outOfRange && corrective.trim() === "") {
      setError("Temperatura je van granice — upiši korektivnu meru.");
      return;
    }
    setSaving(true);
    try {
      const result = await addHaccpEntry(
        kind === "temperature"
          ? { kind, workspaceId, pointType, point, temperatureC: temperature, correctiveAction: corrective, note }
          : { kind, workspaceId, point, note },
      );
      if ("error" in result) {
        setError(result.error.message);
        return;
      }
      toast(outOfRange ? "Sačuvano — temperatura van granice zabeležena." : "Sačuvano.", outOfRange ? "warning" : "success");
      setTempText("");
      setCorrective("");
      setNote("");
      if (kind === "cleaning") setPoint("");
      router.refresh();
    } catch {
      setError("Unos nije sačuvan. Proveri vezu i pokušaj ponovo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <HaccpPage>
      <HaccpHero
        pill={todayReadings === 0 ? "Danas još nema merenja" : `Danas ${todayReadings} ${todayReadings === 1 ? "merenje" : "merenja"}`}
        lead={`Temperature i čišćenje · ${workspaceName}`}
      />

      <div className={cn("stock-kpis stock-kpis-3", styles.kpis)}>
        <KpiCard label="Merenja danas" icon={<Thermometer />} value={String(todayReadings)} tone={todayReadings === 0 ? "warn" : "default"} hint={todayReadings === 0 ? "Još nema merenja danas" : "Hladnjaci najmanje 2× dnevno"} />
        <KpiCard label="Van granice (mesec)" icon={<TriangleAlert />} value={String(alerts)} tone={alerts > 0 ? "bad" : "ok"} hint={alerts > 0 ? "Svako ima korektivnu meru" : "Sve u granicama"} />
        <KpiCard
          label="Poslednje čišćenje"
          icon={<Sparkles />}
          value={lastCleaning ? timeFormat.format(new Date(lastCleaning.createdAt)) : "—"}
          tone={lastCleaning ? "default" : "muted"}
          hint={lastCleaning ? `${shortDateFormat.format(new Date(lastCleaning.createdAt))} · ${lastCleaning.point}` : "Nema unosa ovog meseca"}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="grid gap-6">
          <section data-spotlight className="tb-cd fx-spot-border grid gap-4 p-4 sm:p-5" aria-labelledby={`${id}-new`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id={`${id}-new`} className="text-ui-lg font-semibold text-text">Novi unos</h2>
              <SegmentedControl
                ariaLabel="Vrsta unosa"
                options={KIND_OPTIONS}
                value={kind}
                onChange={(value) => {
                  setKind(value);
                  setPoint("");
                  setError(null);
                }}
              />
            </div>

            {kind === "temperature" ? (
              <>
                <fieldset className="grid gap-2">
                  <legend className={cn(fieldLabel, "mb-2")}>Kontrolna tačka</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {HACCP_PLAN.map((row) => {
                      const active = row.type === pointType;
                      return (
                        <button
                          key={row.type}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPointType(row.type)}
                          className={cn(
                            "focus-ring flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2 text-left outline-none transition-colors",
                            active
                              ? "border-[var(--accent-line)] bg-[var(--accent-soft)] text-text"
                              : "border-border bg-surface-2 text-text-2 hover:border-border-strong",
                          )}
                        >
                          <span className={cn("shrink-0 [&_svg]:size-5", active ? "text-accent" : "text-text-3")} aria-hidden="true">
                            {CCP_ICON[row.type]}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-text">{row.label}</span>
                            <span className="block text-ui-xs tabular-nums text-text-2">{row.limitText}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <div className="grid gap-1.5">
                    <label htmlFor={`${id}-point`} className={fieldLabel}>Uređaj ili proizvod</label>
                    <input
                      id={`${id}-point`}
                      className="field-control"
                      value={point}
                      maxLength={120}
                      list={`${id}-points`}
                      placeholder={pointType === "termicka" || pointType === "toplo" ? "npr. Pileći file" : "npr. Frižider 1"}
                      onChange={(event) => setPoint(event.target.value)}
                    />
                    <datalist id={`${id}-points`}>
                      {knownPoints.map((value) => <option key={value} value={value} />)}
                    </datalist>
                  </div>
                  <div className="grid gap-1.5">
                    <label htmlFor={`${id}-temp`} className={fieldLabel}>Temperatura (°C)</label>
                    <input
                      id={`${id}-temp`}
                      className={cn(
                        "field-control text-center text-2xl font-semibold tabular-nums",
                        outOfRange && "border-danger text-danger-text",
                      )}
                      inputMode="decimal"
                      value={tempText}
                      placeholder="0,0"
                      onChange={(event) => setTempText(event.target.value)}
                      aria-invalid={outOfRange || undefined}
                      aria-describedby={`${id}-status`}
                    />
                  </div>
                </div>

                <div id={`${id}-status`} aria-live="polite">
                  {temperature === null ? (
                    <p className="text-ui-xs text-text-2">Granica za {ccp.label.toLowerCase()}: {ccp.limitText}</p>
                  ) : outOfRange ? (
                    <div className="grid gap-1 rounded-xl border border-danger/30 bg-[var(--danger-soft)] p-3 text-sm">
                      <p className="flex items-center gap-2 font-semibold text-danger-text">
                        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                        Van granice ({ccp.limitText})
                      </p>
                      <p className="text-text-2">Predlog: {ccp.corrective}.</p>
                    </div>
                  ) : (
                    <Badge appearance="outline" variant="success">
                      <CircleCheck className="size-3.5" aria-hidden="true" />
                      U granici · {ccp.limitText}
                    </Badge>
                  )}
                </div>

                {outOfRange ? (
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`${id}-corrective`} className={fieldLabel}>Korektivna mera (obavezno)</label>
                      {corrective.trim() === "" ? (
                        <button type="button" className="focus-ring rounded text-ui-xs font-semibold text-accent outline-none" onClick={() => setCorrective(ccp.corrective)}>
                          Koristi predlog
                        </button>
                      ) : null}
                    </div>
                    <textarea
                      id={`${id}-corrective`}
                      className="field-control py-2"
                      rows={2}
                      value={corrective}
                      maxLength={500}
                      onChange={(event) => setCorrective(event.target.value)}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <fieldset>
                  <legend className={cn(fieldLabel, "mb-2")}>Šta je očišćeno</legend>
                  <div className="flex flex-wrap gap-2">
                    {HACCP_CLEANING_AREAS.map((area) => (
                      <button
                        key={area}
                        type="button"
                        aria-pressed={point === area}
                        className={cn(
                          "focus-ring min-h-11 rounded-full border px-4 py-2 text-ui-xs font-semibold outline-none transition-colors",
                          point === area
                            ? "border-accent bg-accent text-text-on-accent"
                            : "border-border bg-surface-2 text-text hover:border-border-strong",
                        )}
                        onClick={() => setPoint(area)}
                      >
                        {area}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-1.5">
                  <label htmlFor={`${id}-area`} className={fieldLabel}>Ili upiši</label>
                  <input
                    id={`${id}-area`}
                    className="field-control"
                    value={point}
                    maxLength={120}
                    placeholder="npr. Roštilj"
                    onChange={(event) => setPoint(event.target.value)}
                  />
                </div>
              </>
            )}

            <div className="grid gap-1.5">
              <label htmlFor={`${id}-note`} className={fieldLabel}>Napomena (opciono)</label>
              <textarea
                id={`${id}-note`}
                className="field-control py-2"
                rows={2}
                value={note}
                maxLength={500}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            {error ? <p role="alert" className="text-sm text-danger-text">{error}</p> : null}
            <PrimaryButton loading={saving} onClick={save} disabled={point.trim() === ""} fullWidth size="lg">
              Sačuvaj
            </PrimaryButton>
            {point.trim() === "" ? (
              <p className="-mt-2 text-center text-ui-xs text-text-3">
                {kind === "temperature" ? "Upiši uređaj ili proizvod da sačuvaš." : "Izaberi ili upiši šta je očišćeno."}
              </p>
            ) : null}
          </section>

          <section data-spotlight className="tb-cd fx-spot-border grid gap-3 p-4 sm:p-5" aria-labelledby={`${id}-pdf`}>
            <div>
              <h2 id={`${id}-pdf`} className="text-ui-lg font-semibold text-text">PDF za inspekciju</h2>
              <p className="text-sm text-text-2">HACCP plan, dnevnik temperatura i dnevnik čišćenja, spremno za štampu.</p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-sm text-text-2">
                Od
                <input className="field-control" type="date" value={exportFrom} max={exportTo} onChange={(e) => setExportFrom(e.target.value)} />
              </label>
              <label className="grid gap-1 text-sm text-text-2">
                Do
                <input className="field-control" type="date" value={exportTo} min={exportFrom} onChange={(e) => setExportTo(e.target.value)} />
              </label>
              <a
                href={exportHref}
                className={cn("fx-shine focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold outline-none", styles.cta)}
              >
                <Download className="size-4" aria-hidden="true" />
                Preuzmi PDF
              </a>
            </div>
          </section>
        </div>

        <section data-spotlight className="tb-cd fx-spot-border grid gap-4 p-4 sm:p-5" aria-labelledby={`${id}-log`}>
          <div className="flex items-center justify-between gap-2">
            <h2 id={`${id}-log`} className="text-ui-lg font-semibold text-text">Dnevnik ovog meseca</h2>
            <Badge appearance="outline">{entries.length}</Badge>
          </div>
          {entries.length === 0 ? (
            <EmptyState
              icon={<Thermometer />}
              title="Još nema unosa"
              description="Prvo merenje frižidera traje 10 sekundi."
            />
          ) : (
            days.map((day) => (
              <div key={day.key} className="grid gap-2">
                <h3 className="text-ui-xs font-semibold uppercase tracking-wide text-text-3">{day.label}</h3>
                <ul className={cn("grid gap-2", styles.feed)}>
                  {day.list.map((entry) => {
                    const alert = entryAlert(entry);
                    return (
                      <li
                        key={entry.id}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border px-3 py-2.5",
                          alert ? "border-danger/30 bg-[var(--danger-soft)]" : "border-transparent bg-surface-2",
                        )}
                      >
                        <span className={cn("mt-0.5 shrink-0 [&_svg]:size-4", alert ? "text-danger-text" : "text-text-3")} aria-hidden="true">
                          {entry.pointType ? CCP_ICON[entry.pointType] : <Sparkles />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-text">{entry.point}</p>
                          <p className="text-ui-xs text-text-2">
                            {timeFormat.format(new Date(entry.createdAt))}
                            {entry.pointType ? ` · ${haccpCcp(entry.pointType).label}` : " · čišćenje"}
                            {entry.createdByName ? ` · ${entry.createdByName}` : ""}
                          </p>
                          {entry.correctiveAction ? (
                            <p className="mt-1 text-ui-xs text-text">Mera: {entry.correctiveAction}</p>
                          ) : null}
                          {entry.note ? <p className="mt-1 text-ui-xs text-text-2">{entry.note}</p> : null}
                        </div>
                        {entry.temperatureC !== null ? (
                          <p className={cn("shrink-0 text-sm font-semibold tabular-nums", alert ? "text-danger-text" : "text-text")}>
                            {formatTemp(entry.temperatureC)}
                            {alert ? <span className="sr-only"> van granice</span> : null}
                          </p>
                        ) : (
                          <CircleCheck className="size-4 shrink-0 text-success" aria-label="urađeno" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>
    </HaccpPage>
  );
}
