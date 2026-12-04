"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, FileSpreadsheet, Layers, Search, UtensilsCrossed, Wallet } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { normativiPageSr as N } from "@/lib/i18n/catalog-pages";
import { minPlanFor } from "@/lib/plan/entitlements";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { KpiCard } from "@/components/ui/KpiCard";
import { useToast } from "@/components/ui/Toast";
import {
  buildNormRecipe,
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
import { formatDin } from "@/lib/utils/format";
import "@/components/ui/workspace.css";
import "./normativi.css";
import { NativeSelect } from "@/components/ui/NativeSelect";
import { DatePicker } from "@/components/ui/Calendar";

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

function defaultSelection(
  recipes: readonly NormRecipeInput[],
  sales: NormativiSalesMap,
  includeSales: boolean,
): Set<string> {
  const next = new Set<string>();
  for (const recipe of recipes) {
    if (!includeSales || (sales[recipe.id] ?? 0) > 0) next.add(recipe.id);
  }
  return next;
}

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
  const [selected, setSelected] = useState<Set<string>>(() => defaultSelection(initialRecipes, initialSales, true));
  const [previewId, setPreviewId] = useState<string | null>(
    () => defaultSelection(initialRecipes, initialSales, true).values().next().value ?? initialRecipes[0]?.id ?? null,
  );
  const [recipes, setRecipes] = useState(initialRecipes);
  const [sales, setSales] = useState(initialSales);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);

  // Default selection: dishes with sales > 0, or all when sales toggle is off.
  useEffect(() => {
    const next = defaultSelection(recipes, sales, includeSales);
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

  const hero = (pill?: string, actions?: ReactNode) => (
    <WorkspaceHero
      id="normativi-title"
      title={N.title}
      pill={pill}
      lead={`${N.lead} · ${N.leadFormats}`}
      actions={actions}
      icon={<FileSpreadsheet />}
      orbit={[<UtensilsCrossed key="u" />, <Layers key="l" />, <Wallet key="w" />]}
    />
  );

  if (!workspaceId) {
    return (
      <SpotlightGroup className={cn("ws-page", styles.page)}>
        {hero()}
        <p className="text-sm text-text-2">{t.noWorkspace}</p>
      </SpotlightGroup>
    );
  }

  if (locked) {
    return (
      <SpotlightGroup className={cn("ws-page", styles.page)}>
        {hero()}
        <LockPanel
          title={N.lockTitle}
          text={N.lockText}
          bullets={[...N.lockBullets]}
          unlockPlan={minPlanFor("accountingNorms") ?? "pro"}
          preview={<LockGhostTable columns={[t.colIngredient, t.colUnit, t.colNet, t.colWaste, t.colGross]} />}
        />
      </SpotlightGroup>
    );
  }

  const periodInvalid = !isoValid(from) || !isoValid(to) || from > to;

  return (
    <SpotlightGroup className={cn("ws-page nm-page", styles.page)}>
      {hero(formatPeriod(from, to), (
        <>
          <PrimaryButton
            type="button"
            className={cn("fx-shine", styles.cta)}
            leftIcon={<Download className="size-4" aria-hidden />}
            disabled={selectedCount === 0 || periodInvalid || exporting != null}
            loading={exporting === "pdf"}
            onClick={() => void runExport("pdf")}
          >
            {t.exportPdf(selectedCount)}
          </PrimaryButton>
          <PrimaryButton
            type="button"
            variant="outline"
            leftIcon={<FileSpreadsheet className="size-4" aria-hidden />}
            disabled={selectedCount === 0 || periodInvalid || exporting != null}
            loading={exporting === "xlsx"}
            onClick={() => void runExport("xlsx")}
          >
            {t.exportExcel}
          </PrimaryButton>
        </>
      ))}

      {/* Toolbar */}
      <section data-spotlight className="tb-cd nm-toolbar fx-spot-border">
        <div className="tp-norm-bar">
          <div className="tp-fld">
            <span id="norm-period">{t.period}</span>
            <div className="tb-seg2" role="group" aria-labelledby="norm-period">
              {(
                [
                  ["this_month", t.thisMonth],
                  ["last_month", t.lastMonth],
                  ["quarter", t.quarter],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="focus-ring"
                  aria-pressed={preset === value}
                  onClick={() => applyPreset(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="tp-fld">
            <span>{t.from}</span>
            <DatePicker value={from} onValueChange={onFromChange} className="nm-date" />
          </label>
          <label className="tp-fld">
            <span>{t.to}</span>
            <DatePicker value={to} min={from} onValueChange={onToChange} className="nm-date" />
          </label>
          {singleVenue ? null : (
            <label className="tp-fld min-w-[12rem]">
              <span>{t.venue}</span>
              <NativeSelect
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <div className="tp-norm-sw">
            <span>
              <b id="norm-sales">{t.includeSales}</b>
              <small>{t.includeSalesHint}</small>
            </span>
            <button
              type="button"
              role="switch"
              className="tp-sw focus-ring"
              aria-checked={includeSales}
              aria-labelledby="norm-sales"
              onClick={() => setIncludeSales((value) => !value)}
            />
          </div>
          {periodInvalid ? (
            <p className="basis-full text-ui-sm text-danger">{t.periodInvalid}</p>
          ) : null}
          {loading ? (
            <p className="basis-full text-ui-sm text-text-2">{t.loading}</p>
          ) : null}
        </div>
      </section>

      {/* Summary: 3 KPIs (§9.4) */}
      <div className={cn("grid gap-3 sm:grid-cols-3", styles.kpis)}>
        <KpiCard
          label={t.cardDishes}
          icon={<UtensilsCrossed />}
          value={selectedCount}
          suffix={N.kpiDishesOf.replace("{m}", String(recipes.length))}
        />
        <KpiCard
          label={t.cardPortions}
          icon={<Layers />}
          value={includeSales ? formatDin(summary.portionCount) : "—"}
        />
        <KpiCard
          label={t.cardValue}
          icon={<Wallet />}
          value={includeSales ? formatDin(summary.usageValue) : "—"}
          suffix={includeSales ? t.currency : undefined}
          hint={N.kpiValueFoot.replace("{month}", monthGenitive(to))}
        />
      </div>

      {/* Main split */}
      <div className="tp-norm-split">
        {/* Left list */}
        <section data-spotlight className="tb-cd nm-panel fx-spot-border">
          <div className="tb-cd-h">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={selectState === "all"}
                ref={(el) => {
                  if (el) el.indeterminate = selectState === "some";
                }}
                onChange={toggleAll}
                className="tp-ck focus-ring"
                aria-label={selectState === "all" ? t.deselectAll : t.selectAll}
              />
              <h2 className="tb-tl">{t.listTitle}</h2>
            </label>
            <span className="text-ui-sm text-text-3">{includeSales ? t.metaSold : null}</span>
          </div>
          {recipes.length > SEARCH_FROM ? (
            <div className="border-b border-[var(--line)] px-4 py-3">
              <label className="field-input">
                <Search className="size-4" aria-hidden />
                <span className="sr-only">{t.searchPlaceholder}</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                />
              </label>
            </div>
          ) : null}
          <ul className="tp-nlist">
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-ui-sm text-text-2">
                {recipes.length === 0 ? t.emptyList : t.emptySearch}
              </li>
            ) : (
              filtered.map((recipe) => {
                const active = previewId === recipe.id;
                const checked = selected.has(recipe.id);
                const sold = sales[recipe.id] ?? 0;
                const norm = normById.get(recipe.id);
                return (
                  <li key={recipe.id} aria-current={active ? "true" : undefined}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(recipe.id)}
                      className="tp-ck focus-ring"
                      aria-label={recipe.name}
                    />
                    <button
                      type="button"
                      className="focus-ring"
                      aria-pressed={active}
                      onClick={() => setPreviewId(recipe.id)}
                    >
                      <span className="ws-tile" aria-hidden="true">{recipe.name.trim().charAt(0).toUpperCase() || "?"}</span>
                      <span className="tp-nlist-nm">
                        <b>{recipe.name}</b>
                        <small>
                          {t.ingredientsCount(recipe.items.length)}
                          {norm ? ` · ${formatDin(norm.portionCost)} ${t.currency}` : ""}
                        </small>
                      </span>
                      {includeSales ? (
                        <span className={sold > 0 ? "nm-sold" : "nm-sold is-zero"}>{t.portionsShort(sold)}</span>
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        {/* Right preview */}
        <section data-spotlight className="tb-cd nm-panel fx-spot-border">
          {!preview ? (
            <div className="tb-cd-b">
              <p className="text-ui-sm text-text-2">{t.noPreview}</p>
            </div>
          ) : (
            <>
              <div className="tb-cd-h">
                <div className="ws-name">
                  <span className="ws-tile" aria-hidden="true">{preview.name.trim().charAt(0).toUpperCase() || "?"}</span>
                  <h2 className="tb-tl nm-title">
                    {preview.name}
                    <span>{t.unitLine(venueName)}</span>
                  </h2>
                </div>
              </div>
              <div className="tb-cd-b pb-1">
                <dl className="tb-kv tp-kv4 nm-kv">
                  <div>
                    <dt>{t.metaPeriod}</dt>
                    <dd>{formatPeriod(from, to)}</dd>
                  </div>
                  {includeSales ? (
                    <div>
                      <dt>{t.metaSold}</dt>
                      <dd>{t.portionsShort(preview.sold)}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>{t.metaPortionCost}</dt>
                    <dd>
                      {formatDin(preview.portionCost)} {t.currency}
                    </dd>
                  </div>
                  <div>
                    <dt>{t.metaSellPrice}</dt>
                    <dd>
                      {formatDin(preview.sellingPrice)} {t.currency}
                    </dd>
                  </div>
                </dl>
              </div>
              {preview.lines.length === 0 ? (
                <div className="tb-cd-b">
                  <p className="text-ui-sm text-text-2">{t.noIngredients}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="app-table nm-table min-w-[36rem]">
                    <thead>
                      <tr>
                        <th scope="col">{t.colIngredient}</th>
                        <th scope="col">{t.colUnit}</th>
                        <th scope="col" className="text-right">{t.colNet}</th>
                        <th scope="col" className="text-right">{t.colWaste}</th>
                        <th scope="col" className="nm-gross text-right">{t.colGross}</th>
                        {includeSales ? (
                          <th scope="col" className="text-right">{t.colUsage}</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.lines.map((line) => (
                        <tr key={line.ingredientId}>
                          <td className="font-semibold text-text">{line.name}</td>
                          <td className="text-text-2">{line.unit}</td>
                          <td className="text-right tabular-nums">
                            {formatNormNumber(line.net, line.unit)}
                          </td>
                          <td className="text-right tabular-nums text-text-2">
                            {`${String(line.wastePercent).replace(".", ",")}%`}
                          </td>
                          <td className="nm-gross text-right font-semibold tabular-nums text-text">
                            {formatNormNumber(line.gross, line.unit)}
                          </td>
                          {includeSales ? (
                            <td className="text-right tabular-nums">
                              {formatNormNumber(line.usage, line.unit)}{" "}
                              <span className="text-text-3">{line.unit}</span>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          <div className="tb-cd-f">
            <span>{N.footer}</span>
          </div>
        </section>
      </div>
    </SpotlightGroup>
  );
}

/** Search box only once the list gets long; the mockup list has none. */
const SEARCH_FROM = 12;

function formatPeriod(from: string, to: string): string {
  if (!isoValid(from) || !isoValid(to)) return `${from} – ${to}`;
  const d = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${d(from)}–${d(to)}${to.slice(0, 4)}.`
    : `${d(from)}${from.slice(0, 4)}. – ${d(to)}${to.slice(0, 4)}.`;
}

const MONTHS_GEN = ["januara", "februara", "marta", "aprila", "maja", "juna", "jula", "avgusta", "septembra", "oktobra", "novembra", "decembra"];

/** "po nabavnim cenama iz {meseca}": month of the period end (yyyy-mm-dd). */
function monthGenitive(iso: string): string {
  const month = Number(iso.slice(5, 7));
  return month >= 1 && month <= 12 ? MONTHS_GEN[month - 1] : "";
}
