"use client";

import { useEffect, useId, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CircleCheck,
  ClipboardCheck,
  Info,
  ScanSearch,
  Search,
} from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { parseDecimal } from "@/lib/domain/parse";
import * as sr from "@/lib/i18n/sr";
import { popisSr as t } from "@/lib/i18n/popis";
import { minPlanFor } from "@/lib/plan/entitlements";
import { applyInventory } from "@/lib/stock/actions";
import { formatQty } from "@/lib/stock/math";
import { fetchStockRows } from "@/lib/stock/read";
import type { StockRow } from "@/lib/stock/types";
import { cn } from "@/lib/utils/cn";
import { formatMoney } from "@/lib/utils/format";
import "./popis.css";

const VarianceSheet = dynamic(() => import("./VarianceSheet").then((m) => m.VarianceSheet));
const HistorySheet = dynamic(() => import("./HistorySheet").then((m) => m.HistorySheet));

type Frequency = "weekly" | "monthly";
const FREQ_DAYS: Record<Frequency, number> = { weekly: 7, monthly: 30 };
const DAY_MS = 86_400_000;

/** Per browser: the frequency notice was read (gate), chosen frequency, last save per venue. */
const ACK_KEY = "tp-popis:ack";
const FREQ_KEY = "tp-popis:freq";
const lastKey = (venueId: string) => `tp-popis:last:${venueId}`;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the notice just shows again next time */
  }
}

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  return Number.isFinite(time) ? Math.max(0, Math.floor((Date.now() - time) / DAY_MS)) : null;
}

export type PopisWorkspaceProps = {
  venueId: string | null;
  initialRows: StockRow[];
  /** Latest saved correction from stock_moves (null = none recorded). */
  lastPopisAt: string | null;
  locked: boolean;
  userId: string | null;
  loadError: boolean;
};

export function PopisWorkspace({ venueId, initialRows, lastPopisAt, locked, userId, loadError }: PopisWorkspaceProps) {
  const { toast } = useToast();
  const formId = useId();
  const [rows, setRows] = useState(initialRows);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFixed, setSavedFixed] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"variance" | "history" | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  // null until mounted: server and first client render agree, then localStorage decides.
  const [ack, setAck] = useState<boolean | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [freq, setFreq] = useState<Frequency>("monthly");
  const [last, setLast] = useState<string | null>(lastPopisAt);

  useEffect(() => {
    setAck(readLocal(ACK_KEY) === "1");
    const storedFreq = readLocal(FREQ_KEY);
    if (storedFreq === "weekly" || storedFreq === "monthly") setFreq(storedFreq);
    const localLast = venueId ? readLocal(lastKey(venueId)) : null;
    if (localLast && (!lastPopisAt || localLast > lastPopisAt)) setLast(localLast);
  }, [venueId, lastPopisAt]);

  const tracked = useMemo(
    () => rows.filter((row) => row.hasLevel).sort((a, b) => a.name.localeCompare(b.name, "sr")),
    [rows],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("sr");
    return q ? tracked.filter((row) => row.name.toLocaleLowerCase("sr").includes(q)) : tracked;
  }, [tracked, query]);

  const summary = useMemo(() => {
    let done = 0;
    let short = 0;
    let over = 0;
    for (const row of tracked) {
      const counted = parseDecimal(counts[row.ingredientId] ?? "");
      if (counted == null || counted < 0) continue;
      done += 1;
      const money = (counted - row.qty) * (row.price || 0);
      if (money < 0) short += money;
      else over += money;
    }
    return { done, short, over };
  }, [tracked, counts]);

  const days = daysSince(last);
  const due = days == null ? null : FREQ_DAYS[freq] - days;

  function chooseFreq(value: Frequency) {
    setFreq(value);
    writeLocal(FREQ_KEY, value);
  }

  function acknowledge() {
    writeLocal(ACK_KEY, "1");
    setAck(true);
    setIntroOpen(false);
  }

  async function save() {
    if (!venueId) return;
    const lines = tracked.flatMap((row) => {
      const counted = parseDecimal(counts[row.ingredientId] ?? "");
      return counted == null || counted < 0 ? [] : [{ ingredientId: row.ingredientId, counted, unitCost: row.price }];
    });
    if (lines.length === 0) {
      setError(t.saveNone);
      return;
    }
    const fixed = lines.filter((line) => {
      const row = tracked.find((r) => r.ingredientId === line.ingredientId);
      return row && Math.round((line.counted - row.qty) * 10_000) !== 0;
    }).length;
    setSaving(true);
    setError(null);
    try {
      await applyInventory({ venueId, lines, userId });
      const now = new Date().toISOString();
      writeLocal(lastKey(venueId), now);
      setLast(now);
      setCounts({});
      setSavedFixed(fixed);
      toast(t.saved);
      setRows(await fetchStockRows(venueId).catch(() => rows));
    } catch {
      setError(sr.common.error);
    } finally {
      setSaving(false);
    }
  }

  const statusLine = days == null ? t.never : t.lastDone(days);
  const dueLine = due == null ? t.firstHint : due > 0 ? t.dueIn(due) : due === 0 ? t.dueToday : t.overdue(-due);
  const showIntro = ack === false || introOpen;

  return (
    <SpotlightGroup className={cn("ws-page popis", workspaceFx.page)}>
      <WorkspaceHero photo="prep"
        id="popis-title"
        title={t.title}
        pill={statusLine}
        lead={t.lead}
        actions={ack && !locked ? (
          <PrimaryButton variant="outline" leftIcon={<Info aria-hidden="true" />} onClick={() => setIntroOpen((open) => !open)} aria-expanded={introOpen}>
            {introOpen ? t.introClose : t.introReopen}
          </PrimaryButton>
        ) : null}
      />

      {locked ? (
        <UsageStrip label={t.lockedTitle} title={t.lockedTitle} text={t.lockedText} unlockPlan={minPlanFor("stockInventory") ?? undefined} showMeter={false} />
      ) : null}

      {showIntro ? (
        <section className="tb-cd popis-intro" aria-labelledby={`${formId}-intro`}>
          <div className="tb-cd-h">
            <h2 id={`${formId}-intro`}><span className="tb-ic" aria-hidden="true"><CalendarClock /></span>{t.introTitle}</h2>
          </div>
          <div className="tb-cd-b popis-intro-body">
            <p className="popis-intro-when">{t.introWhen}</p>
            <p className="popis-intro-rare">{t.introRare}</p>
            <h3 className="popis-h3">{t.introFixTitle}</h3>
            <div className="popis-kinds">
              <div className="popis-kind is-short">
                <p><ArrowDownRight aria-hidden="true" />{t.introShort}</p>
                <span>{t.introShortText}</span>
              </div>
              <div className="popis-kind is-over">
                <p><ArrowUpRight aria-hidden="true" />{t.introOver}</p>
                <span>{t.introOverText}</span>
              </div>
            </div>
            <p className="popis-muted">{t.introHow}</p>
            <div className="popis-freq">
              <span id={`${formId}-freq`} className="popis-freq-label">{t.freqLabel}</span>
              <SegmentedControl<Frequency>
                ariaLabel={t.freqLabel}
                value={freq}
                onChange={chooseFreq}
                options={[
                  { value: "weekly", label: t.freqWeekly },
                  { value: "monthly", label: t.freqMonthly },
                ]}
              />
            </div>
          </div>
          {ack === false && !locked ? (
            <div className="tb-cd-f">
              <span className="popis-muted">{t.firstHint}</span>
              <PrimaryButton leftIcon={<ClipboardCheck aria-hidden="true" />} onClick={acknowledge}>{t.introStart}</PrimaryButton>
            </div>
          ) : null}
        </section>
      ) : null}

      {ack && !locked ? (
        <p className={cn("popis-due", due != null && due < 0 && "is-late")} role="status">
          <CalendarClock aria-hidden="true" />
          {dueLine}
        </p>
      ) : null}

      {savedFixed != null ? (
        <section className="tb-cd popis-done" aria-live="polite">
          <div className="tb-cd-b popis-done-body">
            <CircleCheck className="popis-done-ic" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2>{t.savedTitle}</h2>
              <p className="popis-muted">{t.savedText(savedFixed)}</p>
            </div>
            <PrimaryButton variant="outline" leftIcon={<ScanSearch aria-hidden="true" />} onClick={() => setSheet("variance")}>
              {t.showVariance}
            </PrimaryButton>
          </div>
        </section>
      ) : null}

      {ack && !locked && venueId ? (
        <section className="tb-cd popis-count" aria-labelledby={`${formId}-count`}>
          <div className="tb-cd-h">
            <h2 id={`${formId}-count`}><span className="tb-ic" aria-hidden="true"><ClipboardCheck /></span>{t.progress(summary.done, tracked.length)}</h2>
            <label className="popis-search">
              <Search aria-hidden="true" />
              <span className="sr-only">{t.search}</span>
              <input type="search" className="field-control" placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>

          {tracked.length === 0 ? (
            <div className="tb-cd-b popis-empty">
              <p className="popis-muted">{loadError ? sr.common.error : t.emptyTracked}</p>
              <Link href="/skladiste" className="popis-link focus-ring">{t.toSkladiste}</Link>
            </div>
          ) : shown.length === 0 ? (
            <p className="tb-cd-b popis-muted" role="status">{t.emptySearch}</p>
          ) : (
            <ul className="popis-list">
              <li className="popis-row popis-row-head" aria-hidden="true">
                <span>{t.colName}</span>
                <span>{t.colExpected}</span>
                <span>{t.colCounted}</span>
                <span>{t.colDiff}</span>
              </li>
              {shown.map((row) => {
                const raw = counts[row.ingredientId] ?? "";
                const counted = parseDecimal(raw);
                const invalid = raw.trim() !== "" && (counted == null || counted < 0);
                const delta = counted == null || invalid ? null : counted - row.qty;
                const money = delta == null ? 0 : delta * (row.price || 0);
                const id = `${formId}-${row.ingredientId}`;
                return (
                  <li key={row.ingredientId} className={cn("popis-row", delta != null && "is-counted")}>
                    <label htmlFor={id} className="popis-name">
                      <b>{row.name}</b>
                      {row.supplierName ? <small>{row.supplierName}</small> : null}
                    </label>
                    <span className="popis-expected">
                      <span className="popis-cell-label">{t.colExpected} </span>
                      {formatQty(row.qty)} {row.unit}
                    </span>
                    <span className="popis-input">
                      <input
                        id={id}
                        className="field-control tabular-nums"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder={formatQty(row.qty)}
                        value={raw}
                        aria-invalid={invalid || undefined}
                        aria-describedby={`${id}-unit${invalid ? ` ${id}-err` : ""}`}
                        onChange={(e) => {
                          const value = e.target.value;
                          setCounts((prev) => ({ ...prev, [row.ingredientId]: value }));
                        }}
                      />
                      <span id={`${id}-unit`} className="popis-unit">{row.unit}</span>
                      <button
                        type="button"
                        className="popis-same focus-ring"
                        title={t.fillExpected}
                        aria-label={`${t.fillExpected}: ${row.name}`}
                        onClick={() => setCounts((prev) => ({ ...prev, [row.ingredientId]: String(row.qty) }))}
                      >
                        =
                      </button>
                      {invalid ? <span id={`${id}-err`} role="alert" className="popis-err">{t.invalid}</span> : null}
                    </span>
                    <span className={cn("popis-diff tabular-nums", delta != null && delta < 0 && "is-short", delta != null && delta > 0 && "is-over")}>
                      {delta == null
                        ? <span className="popis-muted">{t.notCounted}</span>
                        : delta === 0
                          ? "0"
                          : `${delta > 0 ? "+" : ""}${formatQty(delta)} ${row.unit} · ${formatMoney(money)} ${t.din}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {tracked.length > 0 ? (
            <div className="tb-cd-f popis-foot">
              <div className="popis-totals">
                <span className="is-short">{t.shortTotal}: {formatMoney(summary.short)} {t.din}</span>
                <span className="is-over">{t.overTotal}: +{formatMoney(summary.over)} {t.din}</span>
                <small className="popis-muted">{t.skippedNote}</small>
              </div>
              <div className="popis-save">
                {error ? <p role="alert" className="popis-err">{error}</p> : null}
                <PrimaryButton loading={saving} disabled={summary.done === 0} onClick={() => void save()}>
                  {t.save}
                </PrimaryButton>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {venueId && sheet === "variance" ? (
        <VarianceSheet
          open
          onClose={() => setSheet(null)}
          venueId={venueId}
          onOpenHistory={(ingredientId) => {
            setHistoryId(ingredientId);
            setSheet("history");
          }}
        />
      ) : null}
      {venueId && sheet === "history" ? (
        <HistorySheet
          open
          onClose={() => setSheet(null)}
          venueId={venueId}
          ingredientId={historyId}
          ingredientName={rows.find((row) => row.ingredientId === historyId)?.name ?? null}
        />
      ) : null}
    </SpotlightGroup>
  );
}
