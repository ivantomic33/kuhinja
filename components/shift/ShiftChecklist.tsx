"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  CloudOff,
  ListChecks,
  Lock,
  PackageOpen,
  Printer,
  Receipt,
  Timer,
  Users,
  Wifi,
} from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { StatusChip } from "@/components/ui/Chip";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { shiftPageSr as S } from "@/lib/i18n/people-pages";
import type { PlanId } from "@/lib/plan/entitlements";
import { shiftCatalog } from "@/lib/schedule/math";
import type { ShiftTimes } from "@/lib/schedule/types";
import { belgradeTime, SHIFT_TEMPLATE_COOKIE } from "@/lib/shift/template-cookie";
import type { CrewShift, ShiftCrew } from "@/lib/shift/today";
import { usePlanUiOptional } from "@/components/plan/PlanProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ChecklistItemRow } from "@/components/shift/ChecklistItemRow";
import { TimerCard, type ActiveTimer } from "@/components/shift/TimerCard";
import {
  completeChecklistRun,
  createChecklistRun,
  flushChecklistSyncQueue,
  persistChecklistItemDelta,
  hasPendingChecklistWrites,
  loadChecklistRun,
  type RunSnapshot,
} from "@/lib/offline/checklist-sync";
import { cn } from "@/lib/utils/cn";
import * as sr from "@/lib/i18n/sr";
import type { ChecklistItemInput } from "@/lib/schemas/domain";
import { signalTimerEnd } from "@/lib/shift/alerts";
import { SHIFT_QUERY_KEYS } from "@/lib/shift/constants";
import "./shift.css";

export type ShiftChecklistProps = {
  templateId: string;
  templateName: string;
  venueId: string;
  userId: string;
  timerLimit: number | null;
  items: ChecklistItemInput[];
  initialRun: RunSnapshot | null;
  /** item_id → checked_at ISO for the active run (D3). */
  initialCheckedAt?: Record<string, string>;
  templates?: Array<{ id: string; name: string }>;
  todayLabel?: string;
  isChef?: boolean;
  canPrint?: boolean;
  printPlan?: PlanId;
  /** Free: meter "{n}/1 šablon" (§9.5 upsell); null when unlocked. */
  templateLimit?: { used: number; max: number } | null;
  myShift?: CrewShift | null;
  crew?: ShiftCrew | null;
  /** Location template times from the schedule (null = defaults). */
  shiftTimes?: ShiftTimes | null;
  shortages?: ShiftShortage[];
  headerExtra?: ReactNode;
};

export type ShiftShortage = {
  ingredientId: string;
  name: string;
  unit: string;
  qty: number;
  status: "nestalo" | "nisko" | "zahtev";
};

type WakeLockSentinelLike = {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (
    type: "release",
    listener: () => void
  ) => void;
};

function groupItems(items: ChecklistItemInput[]) {
  const map = new Map<string, ChecklistItemInput[]>();
  for (const item of items) {
    const key = item.group?.trim() || sr.shift.groupOther;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return Array.from(map.entries());
}

export function ShiftChecklist({
  templateId,
  templateName,
  venueId,
  userId,
  timerLimit,
  items,
  initialRun,
  initialCheckedAt = {},
  templates = [],
  todayLabel = "",
  isChef = true,
  canPrint = false,
  printPlan = "pro",
  templateLimit = null,
  myShift = null,
  crew = null,
  shiftTimes = null,
  shortages = [],
  headerExtra,
}: ShiftChecklistProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [checkedAt, setCheckedAt] = useState<Record<string, string>>(initialCheckedAt);

  // Remember the last opened template for /shift (§8). Not sensitive.
  useEffect(() => {
    document.cookie = `${SHIFT_TEMPLATE_COOKIE}=${encodeURIComponent(templateId)}; path=/; max-age=31536000; samesite=lax`;
  }, [templateId]);
  const [online, setOnline] = useState(
    // Node 21+ has a global navigator without onLine; treat unknown as online.
    typeof navigator === "undefined" || navigator.onLine !== false
  );
  const [queued, setQueued] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const firedTimersRef = useRef<Set<string>>(new Set());
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const { showFreeLimit } = usePlanUiOptional();

  const maxTimers = timerLimit ?? Number.POSITIVE_INFINITY;

  const runQuery = useQuery({
    queryKey: SHIFT_QUERY_KEYS.run(templateId),
    queryFn: async (): Promise<RunSnapshot | null> => initialRun,
    initialData: initialRun,
    staleTime: Infinity,
  });

  const run = runQuery.data ?? null;
  const runKey = SHIFT_QUERY_KEYS.run(templateId);
  const [writeError, setWriteError] = useState(false);

  const { mutate: saveProgress, isPending: savingProgress } = useMutation({
    scope: { id: `checklist:${userId}:${templateId}` },
    mutationFn: async (operation: { itemId: string } | "start" | "complete") => {
      let current = queryClient.getQueryData<RunSnapshot | null>(runKey);
      if (!current || (operation === "start" && current.status === "completed")) {
        const result = await createChecklistRun({
          venue_id: venueId, template_id: templateId, user_id: userId,
        });
        queryClient.setQueryData(runKey, result.run);
        setQueued(result.queued);
        current = result.run;
      }

      if (operation === "start" || current.status === "completed") return;
      const result = operation === "complete"
        ? await completeChecklistRun(current)
        : await persistChecklistItemDelta({
            run: current,
            itemId: operation.itemId,
            checked: !current.checked_item_ids.includes(operation.itemId),
          });
      queryClient.setQueryData(runKey, result.run);
      setQueued(result.queued);
    },
    onMutate: () => setWriteError(false),
    onError: () => setWriteError(true),
  });

  useEffect(() => {
    if (!initialRun) saveProgress("start");
    else {
      const key = SHIFT_QUERY_KEYS.run(templateId);
      queryClient.setQueryData<RunSnapshot | null>(key, (current) =>
        current?.id === initialRun.id ? current : initialRun
      );
    }
  }, [initialRun, queryClient, saveProgress, templateId]);

  useEffect(() => {
    const onOnline = async () => {
      setOnline(true);
      setSyncing(true);
      try {
        await flushChecklistSyncQueue();
        const key = SHIFT_QUERY_KEYS.run(templateId);
        const current = queryClient.getQueryData<RunSnapshot | null>(key);
        if (current) {
          const synced = await loadChecklistRun(current.id);
          if (synced && queryClient.getQueryData(key) === current) {
            const remaining = await hasPendingChecklistWrites(current.id);
            if (!remaining && queryClient.getQueryData(key) === current) {
              queryClient.setQueryData(key, synced);
              setQueued(false);
            }
          }
        }
      } catch {
        setWriteError(true);
      } finally {
        setSyncing(false);
      }
    };
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (navigator.onLine) void onOnline();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [queryClient, templateId]);


  // Live clock for timers
  useEffect(() => {
    if (timers.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timers.length]);

  // Timer end side-effects
  useEffect(() => {
    for (const timer of timers) {
      if (timer.endsAt > now) continue;
      if (firedTimersRef.current.has(timer.itemId)) continue;
      firedTimersRef.current.add(timer.itemId);
      void signalTimerEnd(sr.shift.timerDone, `${timer.label} — ${sr.shift.timerDoneBody}`);
    }
  }, [timers, now]);

  // Screen Wake Lock while shift is active
  useEffect(() => {
    const active = run?.status === "active";
    let cancelled = false;

    async function requestLock() {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (type: "screen") => Promise<WakeLockSentinelLike>;
          };
        };
        if (!active || !nav.wakeLock) return;
        const sentinel = await nav.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener("release", () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
        });
      } catch {
        // Wake Lock may be denied.
      }
    }

    async function releaseLock() {
      try {
        if (wakeLockRef.current && !wakeLockRef.current.released) {
          await wakeLockRef.current.release();
        }
      } catch {
        // ignore
      } finally {
        wakeLockRef.current = null;
      }
    }

    if (active) {
      void requestLock();
    } else {
      void releaseLock();
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible" && active) {
        void requestLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void releaseLock();
    };
  }, [run?.status]);

  const checkedSet = useMemo(() => {
    return new Set(run?.checked_item_ids ?? []);
  }, [run?.checked_item_ids]);

  const doneCount = useMemo(() => {
    return items.reduce(
      (acc, item) => (checkedSet.has(item.id) ? acc + 1 : acc),
      0
    );
  }, [items, checkedSet]);

  const allDone = items.length > 0 && doneCount === items.length;
  const completed = run?.status === "completed";
  const activeTimerIds = useMemo(
    () => new Set(timers.map((t) => t.itemId)),
    [timers]
  );
  const timersAtLimit = timers.length >= maxTimers;

  const groups = useMemo(() => groupItems(items), [items]);

  const toggleItem = (itemId: string) => {
    if (completed) return;
    const wasChecked = checkedSet.has(itemId);
    setCheckedAt((prev) => {
      const next = { ...prev };
      if (wasChecked) delete next[itemId];
      else next[itemId] = new Date().toISOString();
      return next;
    });
    saveProgress({ itemId });
  };

  const startTimer = useCallback(
    (itemId: string) => {
      const item = items.find((i) => i.id === itemId);
      if (!item || !item.minutes) return;
      if (activeTimerIds.has(itemId)) return;
      if (timers.length >= maxTimers) {
        showFreeLimit("FREE_LIMIT_TIMERS");
        return;
      }

      const totalMs = item.minutes * 60_000;
      setTimers((prev) => [
        ...prev,
        {
          itemId,
          label: item.label,
          endsAt: Date.now() + totalMs,
          totalMs,
        },
      ]);
      firedTimersRef.current.delete(itemId);
    },
    [
      items,
      activeTimerIds,
      timers.length,
      maxTimers,
      showFreeLimit,
    ]
  );

  const stopTimer = useCallback((itemId: string) => {
    setTimers((prev) => prev.filter((t) => t.itemId !== itemId));
    firedTimersRef.current.delete(itemId);
  }, []);

  function completeShift() {
    saveProgress("complete");
    setTimers([]);
  }

  const statusLabel = completed
    ? sr.shift.shiftCompleted
    : online
      ? syncing
        ? sr.shift.syncing
        : queued
          ? sr.shift.offlineHint
          : savingProgress
            ? sr.shift.saveProgress
            : sr.shift.shiftActive
      : sr.shift.offline;

  // The mockup has no status line; show it only when there is news.
  const statusIdle = !completed && online && !syncing && !queued && !savingProgress;
  const shifts = shiftCatalog(shiftTimes);
  const shiftChip = myShift ? `${shifts[myShift].name} ${shifts[myShift].time}` : null;
  const startedAt = belgradeTime(run?.started_at);
  const remaining = items.length - doneCount;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
  const crewCard = crew?.current ? (
    <section data-spotlight className="tp-card tb-cd fx-spot-border sh-side">
      <div className="sh-side-head">
        <h2><span className="sh-side-ic" aria-hidden="true"><Users /></span>{S.onShift} <span className="count-pill">{crew.current.people.length}</span></h2>
        <Link className="sh-link" href="/raspored">{isChef ? S.scheduleLink : S.myShiftsLink}<ChevronRight className="size-4" aria-hidden="true" /></Link>
      </div>
      <ul className="sh-list">
        {crew.current.people.map((person, index) => (
          <li key={`${person.name}-${index}`}>
            <span className="sh-avatar" aria-hidden="true">{initials(person.name)}</span>
            <span className="sh-nm"><b>{person.name}</b><small>{person.role}</small></span>
          </li>
        ))}
        {crew.next ? (
          <li>
            <span className="tb-code" data-code={crew.next.code} aria-hidden="true">{crew.next.code}</span>
            <span className="sh-nm"><b>{shifts[crew.next.code].name} {shifts[crew.next.code].time}</b><small>{crew.next.names.join(", ")}</small></span>
          </li>
        ) : null}
      </ul>
    </section>
  ) : null;
  const shortageCard = shortages.length ? (
    <section data-spotlight className="tp-card tb-cd fx-spot-border sh-side">
      <div className="sh-side-head">
        <h2><span className="sh-side-ic" aria-hidden="true"><PackageOpen /></span>{S.shortages}</h2>
        <Link className="sh-link" href="/trebovanje">{S.trebovanjeLink}<ChevronRight className="size-4" aria-hidden="true" /></Link>
      </div>
      <ul className="sh-list">
        {shortages.map((row) => (
          <li key={row.ingredientId}>
            <span className="sh-nm"><b>{row.name}</b></span>
            <StatusChip tone={row.status === "nestalo" ? "bad" : row.status === "zahtev" ? "info" : "warn"}>
              {row.status === "nestalo" ? S.chipOut : row.status === "zahtev" ? S.chipRequested : S.chipLow}
            </StatusChip>
            <span className="sh-qty">{qtyFormat.format(row.qty)} {row.unit}</span>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <SpotlightGroup className={cn("sh-page ws-page", fx.page)}>
      <WorkspaceHero
        id="shift-title"
        title={S.title}
        pill={shiftChip}
        lead={[todayLabel, templateName, startedAt ? S.startedAt.replace("{time}", startedAt) : null].filter(Boolean).join(" · ")}
        icon={<ListChecks />}
        orbit={[<Timer key="t" />, <Users key="u" />, <PackageOpen key="p" />]}
        actions={<>
          {templates.length > 1 ? (
            <label className="sh-picker">
              <span className="sr-only">{S.templatePicker}</span>
              <ClipboardList className="size-4" aria-hidden="true" />
              <select
                className="field-control"
                value={templateId}
                onChange={(event) => router.push(`/shift/${event.target.value}`)}
              >
                {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </label>
          ) : null}
          {canPrint ? (
            <PrimaryButton variant="outline" leftIcon={<Printer aria-hidden="true" />} onClick={() => window.print()}>{S.print}</PrimaryButton>
          ) : (
            <PrimaryButton variant="outline" disabled leftIcon={<Printer aria-hidden="true" />}>{S.print} <LockChip plan={printPlan} /></PrimaryButton>
          )}
          {headerExtra}
        </>}
      />
      {templateLimit ? (
        <UsageStrip
          label={S.upsellMeter}
          title={S.upsellTitle}
          text={S.upsellText}
          used={templateLimit.used}
          max={templateLimit.max}
          unlockPlan="pro"
        />
      ) : null}

      <div className={cn("sh-status", statusIdle && "sr-only")} role="status">
        {online ? <Wifi className="size-3.5" aria-hidden="true" /> : <CloudOff className="size-3.5" aria-hidden="true" />}
        <span>{statusLabel}</span>
        {run?.status === "active" ? <span>· {sr.shift.wakeLockOn}</span> : null}
      </div>

      <div className="sh-grid">
        <div className="grid gap-4">
          <section data-spotlight className={cn("tp-card tb-cd fx-spot-border sh-progress", (completed || allDone) && "is-done")}>
            <div className="sh-progress-row">
              <span className="sh-hero-ic" aria-hidden="true"><ListChecks /></span>
              <span className="sh-progress-txt">
                <b>{S.progress.replace("{done}", String(doneCount)).replace("{total}", String(items.length))}</b>
                <span>{completed ? sr.shift.shiftCompleted : allDone ? sr.shift.allDone : S.remaining.replace("{n}", String(remaining))}</span>
              </span>
              <strong className="sh-pct" aria-hidden="true">{pct}%</strong>
            </div>
            <div className="sh-bar" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={doneCount} aria-label={S.progress.replace("{done}", String(doneCount)).replace("{total}", String(items.length))}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </section>

          {timers.length > 0 ? (
            <section data-spotlight className="tp-card tb-cd fx-spot-border sh-timers">
              <h2 className="text-base font-semibold">{sr.shift.activeTimers}</h2>
              <div className="flex flex-col gap-2">
                {timers.map((timer) => (
                  <TimerCard key={timer.itemId} timer={timer} now={now} onStop={stopTimer} />
                ))}
              </div>
            </section>
          ) : null}

          {timersAtLimit ? (
            <div className="flex items-start gap-2 rounded-[var(--radius-card)] border border-border bg-surface-2 p-2" role="status">
              <Lock className="mt-1 size-5 shrink-0 text-muted" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-text">{sr.shift.lockedTimers}</p>
                <p className="text-sm text-muted">{sr.shift.lockedTimersHint}</p>
                <PrimaryButton type="button" variant="ghost" className="mt-1" onClick={() => showFreeLimit("FREE_LIMIT_TIMERS")}>
                  {sr.premium.ctaShort}
                </PrimaryButton>
              </div>
            </div>
          ) : null}

          {items.length === 0 ? (
            <section data-spotlight className="tp-card tb-cd fx-spot-border">
              <EmptyState
                icon={<ClipboardList className="size-7" aria-hidden="true" />}
                title={sr.shift.emptyItemsHint}
              />
            </section>
          ) : (
            <section data-spotlight className="tp-card tb-cd fx-spot-border sh-groups">
              {groups.map(([groupName, groupItems]) => (
                <div key={groupName}>
                  <div className="sh-group-head">
                    <h2>{groupName}</h2>
                    <span>{groupItems.filter((item) => checkedSet.has(item.id)).length}/{groupItems.length}</span>
                  </div>
                  <ul className="sh-items">
                    {groupItems.map((item) => (
                      <ChecklistItemRow
                        key={item.id}
                        item={item}
                        checked={checkedSet.has(item.id)}
                        checkedTime={belgradeTime(checkedAt[item.id])}
                        timerActive={activeTimerIds.has(item.id)}
                        timerLocked={timersAtLimit}
                        onToggle={toggleItem}
                        onStartTimer={startTimer}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </div>
        {crewCard || shortageCard ? <div className="grid content-start gap-4">{crewCard}{shortageCard}</div> : null}
      </div>

      {items.length > 0 ? (
        <section className="tp-card sh-end">
          <div>
            <b>{S.endTitle}</b>
            <small>{isChef ? S.endChef : S.endCook}</small>
          </div>
          <div className="sh-end-actions">
            <PrimaryButton
              variant={isChef ? "secondary" : "primary"}
              disabled={completed || savingProgress}
              onClick={completeShift}
              leftIcon={<CheckCircle2 className="size-5" aria-hidden="true" />}
            >
              {completed ? sr.shift.shiftCompleted : S.endButton}
            </PrimaryButton>
            {isChef ? (
              <Link href="/uvoz" className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-accent px-5 font-semibold text-text-on-accent no-underline hover:bg-accent-hover">
                <Receipt className="size-4" aria-hidden="true" />{S.enterSales}
              </Link>
            ) : null}
          </div>
          {writeError ? <p role="alert" className="text-sm text-danger">{sr.common.error}</p> : null}
        </section>
      ) : null}
    </SpotlightGroup>
  );
}

const qtyFormat = new Intl.NumberFormat("sr-RS", { maximumFractionDigits: 2 });

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
