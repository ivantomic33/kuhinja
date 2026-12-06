"use client";

import { ArrowRight } from "lucide-react";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { PosImportAside } from "@/components/pos-import/PosImportAside";
import { PosImportDropzone } from "@/components/pos-import/PosImportDropzone";
import {
  buildMatchRows,
  PosImportMatchStep,
  rowMatchStatus,
  type MatchRowState,
  type SavedPosMapping,
} from "@/components/pos-import/PosImportMatchStep";
import { PosImportReviewStep } from "@/components/pos-import/PosImportReviewStep";
import {
  PosImportStepper,
  type PosImportStepId,
} from "@/components/pos-import/PosImportStepper";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { uvozPageSr } from "@/lib/i18n/uvoz-page";
import { isLegacyXlsFile } from "@/lib/pos-import/file-kind";
import {
  applyPosImport,
  listPosImports,
  listPosMappings,
  type PosImportListItem,
} from "@/lib/pos-import/actions";
import { previewImportDeductions } from "@/lib/pos-import/calc";
import {
  belgradeYesterday,
  formatSaleDateDisplay,
  parseSaleDateInput,
} from "@/lib/pos-import/date";
import { normalizeMatchName, suggestMatches } from "@/lib/pos-import/match";
import { posImportParseResponseSchema } from "@/lib/pos-import/schemas";
import type {
  PosFormatMode,
  PosImportRow,
  PosImportTotals,
} from "@/lib/pos-import/types";
import type { RecipeForSale, StockRow } from "@/lib/stock/types";
import { cn } from "@/lib/utils/cn";
import { formatDin } from "@/lib/utils/format";

export type PosImportWorkspaceProps = {
  workspaceId: string | null;
  venueId: string | null;
  locked: boolean;
  recipes: RecipeForSale[];
  stockRows: StockRow[];
  initialRecent?: PosImportListItem[];
  /** Rendered inside /uvoz tabs (§9.10): the page owns the header and lock-panel. */
  embedded?: boolean;
};

type ParsePayload = {
  fileName: string;
  sha256: string;
  rows: PosImportRow[];
  totals: PosImportTotals;
  detectedSaleDate?: string | null;
};

function money(value: number | null): string {
  if (value == null) return "—";
  return formatDin(value);
}

export function PosImportWorkspace({
  workspaceId,
  venueId,
  locked,
  embedded = false,
  recipes,
  stockRows,
  initialRecent = [],
}: PosImportWorkspaceProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<PosImportStepId>(1);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsePayload | null>(null);
  const [matchRows, setMatchRows] = useState<MatchRowState[]>([]);
  const [formatMode, setFormatMode] = useState<PosFormatMode>("auto");
  const [recent, setRecent] = useState<PosImportListItem[]>(initialRecent);
  const [saleDateInput, setSaleDateInput] = useState(() =>
    formatSaleDateDisplay(belgradeYesterday()),
  );

  const saleDateIso = useMemo(
    () => parseSaleDateInput(saleDateInput),
    [saleDateInput],
  );

  const recipeOptions = useMemo(
    () => recipes.map((r) => ({ id: r.id, name: r.name })),
    [recipes],
  );

  const stockMap = useMemo(() => {
    const map = new Map<string, StockRow>();
    for (const row of stockRows) map.set(row.ingredientId, row);
    return map;
  }, [stockRows]);

  const refreshRecent = useCallback(async () => {
    if (!workspaceId || locked) return;
    const result = await listPosImports({
      workspaceId,
      venueId: venueId ?? undefined,
      limit: 10,
    });
    if ("data" in result) setRecent(result.data);
  }, [locked, venueId, workspaceId]);

  const initMatches = useCallback(
    (rows: PosImportRow[], savedMappings: SavedPosMapping[] = []) => {
      const suggestions = suggestMatches(rows, recipeOptions);
      setMatchRows(buildMatchRows(rows, suggestions, savedMappings, normalizeMatchName));
    },
    [recipeOptions],
  );

  const onFile = useCallback(
    async (next: File | null, mode: PosFormatMode = formatMode) => {
      setFile(next);
      setParsed(null);
      setMatchRows([]);
      setError(null);
      setStep(1);
      if (!next) return;
      if (!workspaceId) {
        setError(t.noWorkspace);
        return;
      }

      if (isLegacyXlsFile(next.name, next.type)) {
        setError(t.errorXls);
        return;
      }

      setBusy(true);
      try {
        const body = new FormData();
        body.set("file", next);
        body.set("workspaceId", workspaceId);
        body.set("format", mode);

        const [response, mappings] = await Promise.all([
          fetch("/api/pos-import/parse", {
            method: "POST",
            body,
            credentials: "same-origin",
          }),
          venueId ? listPosMappings({ workspaceId, venueId }) : Promise.resolve({ data: [] }),
        ]);

        const data = (await response.json().catch(() => null)) as
          | ParsePayload
          | { error?: { message?: string; code?: string } }
          | null;

        if (!response.ok) {
          const code =
            data && "error" in data ? data.error?.code : undefined;
          const message =
            code === "XLS_NOT_SUPPORTED"
              ? t.errorXls
              : data && "error" in data
                ? (data.error?.message ?? t.errorGeneric)
                : t.errorGeneric;
          setError(message);
          setFile(null);
          return;
        }

        const validated = posImportParseResponseSchema.safeParse(data);
        if (!validated.success || "error" in mappings) {
          setError(t.errorGeneric);
          setFile(null);
          return;
        }
        const payload = validated.data;
        setParsed(payload);
        initMatches(payload.rows, mappings.data);
        if (payload.detectedSaleDate) {
          setSaleDateInput(formatSaleDateDisplay(payload.detectedSaleDate));
        }
      } catch {
        setError(t.errorUnreadable);
        setFile(null);
      } finally {
        setBusy(false);
      }
    },
    [formatMode, initMatches, workspaceId, venueId],
  );

  const onFormatChange = useCallback(
    (mode: PosFormatMode) => {
      setFormatMode(mode);
      if (file) void onFile(file, mode);
    },
    [file, onFile],
  );

  const reviewPreview = useMemo(() => {
    const matched = matchRows
      .filter((row) => {
        const status = rowMatchStatus(row);
        return (
          (status === "matched" || status === "suggested") &&
          row.recipeId != null
        );
      })
      .map((row) => ({
        recipeId: row.recipeId as string,
        quantity: row.quantity,
      }));
    return previewImportDeductions(recipes, matched, stockMap);
  }, [matchRows, recipes, stockMap]);

  const onConfirm = useCallback(async () => {
    if (!workspaceId || !venueId || !parsed || !saleDateIso || confirming) {
      if (!venueId) toast(t.confirmError, "danger");
      return;
    }

    const lines = matchRows
      .filter((row) => {
        const status = rowMatchStatus(row);
        return (
          !row.skipped &&
          (status === "matched" || status === "suggested") &&
          row.recipeId != null
        );
      })
      .map((row) => ({
        posName: row.name,
        recipeId: row.recipeId as string,
        portions: row.quantity,
      }));

    if (lines.length === 0) {
      toast(t.matchNeedOne, "warning");
      return;
    }

    const remember = matchRows
      .filter((row) => row.remember)
      .map((row) =>
        row.skipped
          ? {
              posName: row.name,
              action: "skip" as const,
              recipeId: null,
            }
          : row.recipeId
            ? {
                posName: row.name,
                action: "recipe" as const,
                recipeId: row.recipeId,
              }
            : null,
      )
      .filter((row): row is NonNullable<typeof row> => row != null);

    setConfirming(true);
    try {
      const result = await applyPosImport({
        workspaceId,
        venueId,
        saleDate: saleDateIso,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        lines,
        remember,
      });

      if ("error" in result) {
        const message =
          result.error.code === "VALIDATION_ERROR" &&
          result.error.message.toLowerCase().includes("već uvezen")
            ? t.duplicateImport
            : result.error.message || t.confirmError;
        toast(message, "danger");
        return;
      }

      toast(t.confirmSuccess, "success");
      setStep(4);
      setFile(null);
      setParsed(null);
      setMatchRows([]);
      await refreshRecent();
    } catch {
      toast(t.confirmError, "danger");
    } finally {
      setConfirming(false);
    }
  }, [
    confirming,
    matchRows,
    parsed,
    refreshRecent,
    saleDateIso,
    toast,
    venueId,
    workspaceId,
  ]);

  const saleDateLabel = formatSaleDateDisplay(
    saleDateIso ?? belgradeYesterday(),
  );

  if (!workspaceId) {
    return (
      <div className="grid gap-4">
        <PageHeader title={t.title} description={t.subtitle} />
        <p className="text-sm text-text-2">{t.noWorkspace}</p>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="grid gap-4">
        <PageHeader title={t.title} description={t.subtitle} />
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6">
          <h2 className="text-ui-lg font-semibold text-text">{t.lockedTitle}</h2>
          <p className="mt-2 max-w-xl text-ui-sm text-text-2">{t.lockedBody}</p>
          <Link
            href="/premium#plan-pro"
            className={cn(
              "focus-ring mt-4 inline-flex h-11 items-center justify-center rounded-[10px] px-4",
              "bg-accent text-ui-sm font-semibold text-text-on-accent hover:bg-accent-hover",
            )}
          >
            {t.lockedCta}
          </Link>
        </div>
      </div>
    );
  }

  const canProceed = Boolean(parsed) && !busy && saleDateIso != null;

  return (
    <div className="grid gap-5">
      {embedded ? <PosImportStepper current={step} /> : (
        <PageHeader
          title={t.title}
          description={t.subtitle}
          eyebrow={<PosImportStepper current={step} />}
        />
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-6">
          {step === 1 ? (
            <section className="tb-cd" aria-labelledby="pos-step1-title">
              <div className="tb-cd-h">
                <h2 id="pos-step1-title">{t.dailyReport}</h2>
              </div>
              <div className="tb-cd-b grid gap-4">
              <PosImportDropzone
                file={file}
                busy={busy}
                error={error}
                fileMeta={parsed ? `${t.rowsLabel(parsed.totals.rowCount)}${parsed.totals.amount != null ? ` · ${money(parsed.totals.amount)} din` : ""}` : null}
                onFile={(f) => {
                  void onFile(f);
                }}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-ui-sm font-medium text-text">
                    {t.saleDate}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="dd.mm.yyyy."
                    value={saleDateInput}
                    onChange={(event) => setSaleDateInput(event.target.value)}
                    className={cn(
                      "h-11 rounded-[10px] border border-border bg-surface-2 px-3 text-ui-sm text-text",
                      "outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
                      saleDateInput &&
                        saleDateIso == null &&
                        "border-danger",
                    )}
                    aria-invalid={
                      saleDateInput.length > 0 && saleDateIso == null
                    }
                    aria-describedby="pos-sale-date-hint"
                  />
                  <span
                    id="pos-sale-date-hint"
                    className="sr-only"
                  >
                    {t.saleDateHint}
                  </span>
                </label>

                <label className="grid gap-1.5">
                  <span className="text-ui-sm font-medium text-text">
                    {t.posFormat}
                  </span>
                  <select
                    value={formatMode}
                    onChange={(event) =>
                      onFormatChange(event.target.value as PosFormatMode)
                    }
                    className="h-11 rounded-[10px] border border-border bg-surface-2 px-3 text-ui-sm text-text outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
                  >
                    <option value="auto">{t.formatAuto}</option>
                    <option value="columns">{t.formatColumns}</option>
                  </select>
                </label>
              </div>

              {parsed && parsed.totals.skippedRows > 0 ? (
                <p className="text-ui-sm text-text-2" role="status">
                  {t.skippedRows(parsed.totals.skippedRows)}
                </p>
              ) : null}
              </div>

              <div className="tb-cd-f">
                <span className="text-ui-xs text-text-3">{uvozPageSr.kasaHint}</span>
                <PrimaryButton
                  type="button"
                  leftIcon={<ArrowRight aria-hidden="true" />}
                  disabled={!canProceed}
                  onClick={() => {
                    if (parsed && matchRows.length === 0) {
                      initMatches(parsed.rows);
                    }
                    setStep(2);
                  }}
                >
                  {t.loadAndMatch}
                </PrimaryButton>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <PosImportMatchStep
              saleDateLabel={`${saleDateLabel}${
                parsed ? ` · ${t.rowsLabel(parsed.totals.rowCount)}` : ""
              }`}
              rows={matchRows}
              recipes={recipeOptions}
              onChange={setMatchRows}
              onBack={() => setStep(1)}
              onContinue={() => setStep(3)}
            />
          ) : null}

          {step === 3 ? (
            <PosImportReviewStep
              saleDateLabel={saleDateLabel}
              posAmount={parsed?.totals.amount ?? null}
              preview={reviewPreview}
              onBack={() => setStep(2)}
              onConfirm={() => {
                void onConfirm();
              }}
            />
          ) : null}

          {step === 4 ? (
            <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5">
              <h2 className="text-ui-lg font-semibold text-text">
                {t.stepDone}
              </h2>
              <p className="text-ui-sm text-text-2">{t.confirmSuccess}</p>
              <div>
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setSaleDateInput(formatSaleDateDisplay(belgradeYesterday()));
                  }}
                >
                  {t.loadAndMatch}
                </PrimaryButton>
              </div>
            </section>
          ) : null}
        </div>

        <PosImportAside
          workspaceId={workspaceId}
          recent={recent}
          onRecentChange={setRecent}
        />
      </div>
    </div>
  );
}
