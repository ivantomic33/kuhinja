"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { KpiCard } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import {
  buildNormRecipe,
  formatMoneyRsd,
  formatNormNumber,
  summarizeNorms,
  type NormRecipeInput,
  type NormRecipeResult,
} from "@/lib/normativi/calc";
import {
  boundsForPreset,
  detectPreset,
  type NormativiPeriodPreset,
} from "@/lib/normativi/period";
import type { NormativiSalesMap, NormativiVenue } from "@/lib/normativi/read";
import { normativiSr as t } from "@/lib/i18n/normativi";
import { cn } from "@/lib/utils/cn";

export type NormativiWorkspaceProps = {
  workspaceId: string | null;
  locked: boolean;
  venues: NormativiVenue[];
  initialVenueId: string | null;
  initialFrom: string;
  initialTo: string;
  recipes: NormRecipeInput[];
  sales: NormativiSalesMap;
};

type SelectState = "none" | "some" | "all";

function isoValid(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function NormativiWorkspace({
  workspaceId,
  locked,
  venues,
  initialVenueId,
  initialFrom,
  initialTo,
  recipes: initialRecipes,
  sales: initialSales,
}: NormativiWorkspaceProps) {
  const { toast } = useToast();
  const [preset, setPreset] = useState<NormativiPeriodPreset | "custom">(
    () => detectPreset(initialFrom, initialTo) ?? "last_month",
  );
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [venueId, setVenueId] = useState(
    initialVenueId ?? venues[0]?.id ?? "",
  );
  const [includeSales, setIncludeSales] = useState(true);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [recipes, setRecipes] = useState(initialRecipes);
  const [sales, setSales] = useState(initialSales);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);

  // Default selection: dishes with sales > 0, or all when sales toggle is off.
  useEffect(() => {
    const next = new Set<string>();
    for (const recipe of recipes) {
      const sold = sales[recipe.id] ?? 0;
      if (!includeSales || sold > 0) next.add(recipe.id);
    }
    setSelected(next);
    setPreviewId((prev) => {
      if (prev && next.has(prev)) return prev;
      return next.values().next().value ?? recipes[0]?.id ?? null;
    });
  }, [recipes, sales, includeSales]);

  // Reload when venue or period changes (client fetch via same page data is SSR-only;
  // for period/venue we re-fetch through a lightweight endpoint pattern: full reload query).
  useEffect(() => {
    if (!workspaceId || !venueId || locked) return;
    if (
      venueId === (initialVenueId ?? "") &&
      from === initialFrom &&
      to === initialTo
    ) {
      setRecipes(initialRecipes);
      setSales(initialSales);
      return;
    }
    if (!isoValid(from) || !isoValid(to) || from > to) return;

    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      venueId,
      from,
      to,
      workspaceId,
    });
    void fetch(`/api/normativi/data?${params.toString()}`, {
      credentials: "same-origin",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("load");
        return res.json() as Promise<{
          recipes: NormRecipeInput[];
          sales: NormativiSalesMap;
        }>;
      })
      .then((data) => {
        if (cancelled) return;
        setRecipes(data.recipes ?? []);
        setSales(data.sales ?? {});
      })
      .catch(() => {
        if (!cancelled) toast("Podaci nisu učitani.", "danger");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    workspaceId,
    venueId,
    from,
    to,
    locked,
    initialVenueId,
    initialFrom,
    initialTo,
    initialRecipes,
    initialSales,
    toast,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("sr");
    const list = q
      ? recipes.filter((r) => r.name.toLocaleLowerCase("sr").includes(q))
      : recipes;
    return [...list].sort((a, b) =>
      a.name.localeCompare(b.name, "sr", { sensitivity: "base" }),
    );
  }, [recipes, query]);

  const selectState: SelectState = useMemo(() => {
    if (filtered.length === 0) return "none";
    const n = filtered.filter((r) => selected.has(r.id)).length;
    if (n === 0) return "none";
    if (n === filtered.length) return "all";
    return "some";
  }, [filtered, selected]);

  const selectedRecipes = useMemo(() => {
    return recipes
      .filter((r) => selected.has(r.id))
      .sort((a, b) => a.name.localeCompare(b.name, "sr", { sensitivity: "base" }));
  }, [recipes, selected]);

  const normById = useMemo(() => {
    const map = new Map<string, NormRecipeResult>();
    for (const recipe of recipes) {
      map.set(
        recipe.id,
        buildNormRecipe(recipe, sales[recipe.id] ?? 0, includeSales),
      );
    }
    return map;
  }, [recipes, sales, includeSales]);

  const exportNorms = useMemo(
    () => selectedRecipes.map((r) => normById.get(r.id)!).filter(Boolean),
    [selectedRecipes, normById],
  );

  const summary = useMemo(
    () => summarizeNorms(exportNorms, includeSales),
    [exportNorms, includeSales],
  );

  const preview = previewId ? normById.get(previewId) ?? null : null;
  const venueName =
    venues.find((v) => v.id === venueId)?.name ?? venues[0]?.name ?? "Lokal";
  const singleVenue = venues.length <= 1;
  const selectedCount = selected.size;

  function applyPreset(next: NormativiPeriodPreset) {
    const bounds = boundsForPreset(next);
    setPreset(next);
    setFrom(bounds.from);
    setTo(bounds.to);
  }

  function onFromChange(value: string) {
    setFrom(value);
    setPreset("custom");
  }

  function onToChange(value: string) {
    setTo(value);
    setPreset("custom");
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (selectState === "all") {
        for (const r of filtered) next.delete(r.id);
      } else {
        for (const r of filtered) next.add(r.id);
      }
      return next;
    });
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runExport(format: "pdf" | "xlsx") {
    if (!workspaceId || selectedCount === 0) return;
    setExporting(format);
    try {
      const params = new URLSearchParams({
        format,
        from,
        to,
        venueId,
        recipeIds: [...selected].join(","),
        includeSales: includeSales ? "1" : "0",
        workspaceId,
      });
      const res = await fetch(`/api/normativi/export?${params.toString()}`, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? t.exportError);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `normativi-${from}-${to}.${format === "pdf" ? "pdf" : "xlsx"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(err instanceof Error ? err.message : t.exportError, "danger");
    } finally {
      setExporting(null);
    }
  }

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

  const periodInvalid = !isoValid(from) || !isoValid(to) || from > to;

  return (
    <div className="grid gap-5">
      <PageHeader title={t.title} description={t.subtitle} />

      {/* Toolbar */}
      <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4">
        <SegmentedControl
          ariaLabel={t.periodAria}
          size="sm"
          value={preset === "custom" ? "last_month" : preset}
          onChange={(value) => applyPreset(value)}
          options={[
            { value: "this_month", label: t.thisMonth },
            { value: "last_month", label: t.lastMonth },
            { value: "quarter", label: t.quarter },
          ]}
        />

        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-ui-sm text-text-2">
            {t.from}
            <input
              type="date"
              value={from}
              onChange={(e) => onFromChange(e.target.value)}
              className="focus-ring h-11 rounded-[10px] border border-border-strong bg-background px-3 text-ui-sm text-text"
            />
          </label>
          <label className="grid gap-1 text-ui-sm text-text-2">
            {t.to}
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => onToChange(e.target.value)}
              className="focus-ring h-11 rounded-[10px] border border-border-strong bg-background px-3 text-ui-sm text-text"
            />
          </label>
          <label className="grid min-w-[12rem] flex-1 gap-1 text-ui-sm text-text-2">
            {t.venue}
            <select
              value={venueId}
              disabled={singleVenue}
              onChange={(e) => setVenueId(e.target.value)}
              className="focus-ring h-11 rounded-[10px] border border-border-strong bg-background px-3 text-ui-sm text-text disabled:opacity-70"
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex h-11 items-center gap-2 rounded-[10px] border border-border bg-background px-3 text-ui-sm text-text">
            <input
              type="checkbox"
              checked={includeSales}
              onChange={(e) => {
                setIncludeSales(e.target.checked);
              }}
              className="size-4 accent-[var(--accent)]"
            />
            <span>{t.includeSales}</span>
          </label>
        </div>
        {periodInvalid ? (
          <p className="text-ui-sm text-danger">Od mora biti pre ili jednak Do.</p>
        ) : null}
        {loading ? (
          <p className="text-ui-sm text-text-2">Učitavam…</p>
        ) : null}
      </section>

      {/* Summary */}
      <div
        className={cn(
          "grid gap-3",
          includeSales
            ? "sm:grid-cols-3"
            : "sm:grid-cols-1 max-w-sm",
        )}
      >
        <KpiCard label={t.cardDishes} value={String(summary.dishCount)} />
        {includeSales ? (
          <>
            <KpiCard
              label={t.cardPortions}
              value={formatMoneyRsd(summary.portionCount).replace(",00", "")}
            />
            <KpiCard
              label={t.cardValue}
              value={formatMoneyRsd(summary.usageValue)}
              suffix={t.currency}
            />
          </>
        ) : null}
      </div>

      {/* Main split */}
      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Left list */}
        <section className="flex min-h-[28rem] flex-col rounded-[var(--radius-card)] border border-border bg-surface">
          <div className="border-b border-border p-3">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-3"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="focus-ring h-11 w-full rounded-[10px] border border-border-strong bg-background py-2 pl-10 pr-3 text-ui-sm text-text"
              />
            </label>
            <div className="mt-3 flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-ui-sm text-text">
                <input
                  type="checkbox"
                  checked={selectState === "all"}
                  ref={(el) => {
                    if (el) el.indeterminate = selectState === "some";
                  }}
                  onChange={toggleAll}
                  className="size-4 accent-[var(--accent)]"
                  aria-label={
                    selectState === "all" ? t.deselectAll : t.selectAll
                  }
                />
                <span className="text-text-2">
                  {selectState === "all" ? t.deselectAll : t.selectAll}
                </span>
              </label>
              <span className="text-ui-xs text-text-3">
                {t.selectedCount(selectedCount, recipes.length)}
              </span>
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-1" role="listbox">
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-ui-sm text-text-2">
                {recipes.length === 0 ? t.emptyList : t.emptySearch}
              </li>
            ) : (
              filtered.map((recipe) => {
                const active = previewId === recipe.id;
                const checked = selected.has(recipe.id);
                const sold = sales[recipe.id] ?? 0;
                return (
                  <li key={recipe.id}>
                    <div
                      role="option"
                      aria-selected={checked}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "relative flex cursor-pointer items-center gap-2 rounded-[10px] px-2 py-2",
                        active
                          ? "bg-[var(--accent-soft)] text-accent"
                          : "hover:bg-surface-2",
                      )}
                      onClick={() => setPreviewId(recipe.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPreviewId(recipe.id);
                        }
                      }}
                      tabIndex={0}
                    >
                      {active ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent"
                        />
                      ) : null}
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(recipe.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="size-4 shrink-0 accent-[var(--accent)]"
                        aria-label={recipe.name}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-ui-sm font-medium text-text">
                          {recipe.name}
                        </p>
                        {includeSales ? (
                          <p className="text-ui-xs text-text-3">
                            {t.portionsUnit(sold)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        {/* Right preview */}
        <section className="min-h-[28rem] rounded-[var(--radius-card)] border border-border bg-surface p-5">
          {!preview ? (
            <p className="text-ui-sm text-text-2">{t.noPreview}</p>
          ) : (
            <article className="grid gap-4">
              <div>
                <p className="text-ui-xs font-medium uppercase tracking-wide text-text-3">
                  {t.docLabel}
                </p>
                <h2 className="mt-1 text-ui-xl font-semibold text-text">
                  {preview.name}
                </h2>
                <p className="mt-1 text-ui-sm text-text-2">
                  {t.unitLine(venueName)}
                </p>
              </div>

              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[10px] border border-border bg-background p-3">
                  <dt className="text-ui-xs text-text-3">{t.metaPeriod}</dt>
                  <dd className="mt-1 text-ui-sm font-medium text-text tabular-nums">
                    {from} – {to}
                  </dd>
                </div>
                {includeSales ? (
                  <div className="rounded-[10px] border border-border bg-background p-3">
                    <dt className="text-ui-xs text-text-3">{t.metaSold}</dt>
                    <dd className="mt-1 text-ui-sm font-medium text-text tabular-nums">
                      {t.portionsUnit(preview.sold)}
                    </dd>
                  </div>
                ) : null}
                <div className="rounded-[10px] border border-border bg-background p-3">
                  <dt className="text-ui-xs text-text-3">{t.metaPortionCost}</dt>
                  <dd className="mt-1 text-ui-sm font-medium text-text tabular-nums">
                    {formatMoneyRsd(preview.portionCost)} {t.currency}
                  </dd>
                </div>
                <div className="rounded-[10px] border border-border bg-background p-3">
                  <dt className="text-ui-xs text-text-3">{t.metaSellPrice}</dt>
                  <dd className="mt-1 text-ui-sm font-medium text-text tabular-nums">
                    {formatMoneyRsd(preview.sellingPrice)} {t.currency}
                  </dd>
                </div>
              </dl>

              {preview.lines.length === 0 ? (
                <p className="text-ui-sm text-text-2">{t.noIngredients}</p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-border">
                  <table className="w-full min-w-[36rem] border-collapse text-left text-ui-sm">
                    <thead className="bg-surface-2 text-text-2">
                      <tr>
                        <th className="px-3 py-2 font-medium">
                          {t.colIngredient}
                        </th>
                        <th className="px-3 py-2 font-medium">{t.colUnit}</th>
                        <th className="px-3 py-2 font-medium">{t.colNet}</th>
                        <th className="px-3 py-2 font-medium">{t.colWaste}</th>
                        <th className="px-3 py-2 font-medium">{t.colGross}</th>
                        {includeSales ? (
                          <th className="px-3 py-2 font-medium">
                            {t.colUsage}
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.lines.map((line) => (
                        <tr
                          key={line.ingredientId}
                          className="border-t border-border"
                        >
                          <td className="px-3 py-2 text-text">{line.name}</td>
                          <td className="px-3 py-2 text-text-2">{line.unit}</td>
                          <td className="px-3 py-2 tabular-nums text-text">
                            {formatNormNumber(line.net, line.unit)}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-text-2">
                            {`${String(line.wastePercent).replace(".", ",")}%`}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-text">
                            {formatNormNumber(line.gross, line.unit)}
                          </td>
                          {includeSales ? (
                            <td className="px-3 py-2 tabular-nums text-text">
                              {formatNormNumber(line.usage, line.unit)}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          )}
        </section>
      </div>

      {/* Export bar */}
      <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-ui-sm text-text-2">{t.exportHint}</p>
        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton
            type="button"
            variant="secondary"
            leftIcon={<FileSpreadsheet className="size-4" aria-hidden />}
            disabled={selectedCount === 0 || periodInvalid || exporting != null}
            loading={exporting === "xlsx"}
            onClick={() => void runExport("xlsx")}
          >
            {t.exportExcel}
          </PrimaryButton>
          <PrimaryButton
            type="button"
            leftIcon={<Download className="size-4" aria-hidden />}
            disabled={selectedCount === 0 || periodInvalid || exporting != null}
            loading={exporting === "pdf"}
            onClick={() => void runExport("pdf")}
          >
            {t.exportPdf(selectedCount)}
          </PrimaryButton>
        </div>
      </section>
    </div>
  );
}
