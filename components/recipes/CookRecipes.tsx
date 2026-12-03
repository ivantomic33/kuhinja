"use client";

import Link from "next/link";
import { ChevronRight, Printer, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { allergenLabel, isAllergenCode } from "@/lib/allergens/catalog";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import RouteError from "@/components/ui/RouteError";
import { useToast } from "@/components/ui/Toast";
import { cookSr } from "@/lib/i18n/cook";
import { sr } from "@/lib/i18n/sr";
import type { CookRecipeDetail as Detail, CookRecipeRow } from "@/lib/recipes/cook";
import { cn } from "@/lib/utils/cn";
import { CookRecipeDetail } from "./CookRecipeDetail";

const t = cookSr.recipes;

export function PrintRecipeButton() {
  const { toast } = useToast();
  return (
    <PrimaryButton
      variant="outline"
      leftIcon={<Printer aria-hidden="true" />}
      onClick={() => {
        toast(t.printing);
        window.setTimeout(() => window.print(), 50);
      }}
    >
      {t.print}
    </PrimaryButton>
  );
}

/**
 * Kuvar Recepti: read-only list (Recept · Sastojaka) + detail on desktop
 * (60/40); on mobile a row opens /recipes/{id}. Never renders money.
 */
export function CookRecipes({
  rows,
  selected,
  loadError = false,
}: {
  rows: CookRecipeRow[];
  selected: Detail | null;
  loadError?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("sr-Latn");
    return q ? rows.filter((row) => row.name.toLocaleLowerCase("sr-Latn").includes(q)) : rows;
  }, [rows, query]);

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title={t.title}
        lead={[t.count(rows.length), t.readOnly]}
        actions={selected ? <PrintRecipeButton /> : rows.length ? (
          <Link
            href="/allergens/print"
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong px-3 text-sm font-semibold"
          >
            <Printer className="size-4" aria-hidden="true" />
            {sr.allergens.menuButton}
          </Link>
        ) : null}
      />
      {loadError ? (
        <RouteError message={sr.listStates.recipes.error} />
      ) : (
        <>
        <FilterBar
          search={
            <div className="field-input">
              <Search className="size-4" aria-hidden="true" />
              <label className="sr-only" htmlFor="cook-recipe-search">{t.search}</label>
              <input
                id="cook-recipe-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.search}
              />
            </div>
          }
          filters={
            <button type="button" className="tp-fc focus-ring" aria-pressed="true" onClick={() => setQuery("")}>
              {t.all}<span className="tp-fc-n">{rows.length}</span>
            </button>
          }
        />
        {rows.length === 0 ? (
          // Same page anatomy as with data (search + filter stay); the message lives in the list card.
          <section className="tp-card">
            <EmptyState title={sr.listStates.recipes.empty} description={t.emptyDescription} />
          </section>
        ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="tp-card tp-cook-list min-w-0 overflow-hidden">
            {filtered.length === 0 ? (
              <p className="p-4 text-ui-sm text-text-2">{t.noResults}</p>
            ) : (
              <table className="w-full border-collapse text-left text-ui-sm">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-text-3">
                    <th scope="col" className="px-4 py-2.5">{t.colRecipe}</th>
                    <th scope="col" className="px-4 py-2.5 text-right">{t.colItems}</th>
                    <th scope="col" className="w-10 px-2"><span className="sr-only">{t.open}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const active = selected?.id === row.id;
                    return (
                      <tr key={row.id} className={cn("border-t border-[var(--line)]", active && "bg-[var(--card-2)]")}>
                        <td className={cn("h-[52px] px-4", active && "shadow-[inset_3px_0_0_var(--accent)]")}>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link href={`/recipes/${row.id}`} className="font-semibold text-text no-underline lg:hidden">{row.name}</Link>
                            <Link
                              href={`/recipes?r=${row.id}`}
                              scroll={false}
                              aria-current={active ? "true" : undefined}
                              className="hidden font-semibold text-text no-underline lg:inline"
                            >
                              {row.name}
                            </Link>
                            {row.allergens.map((code) => (
                              <span key={code} className="tp-alg">{isAllergenCode(code) ? allergenLabel(code) : code}</span>
                            ))}
                          </span>
                        </td>
                        <td className="h-[52px] px-4 text-right tabular-nums text-text">{row.ingredientCount}</td>
                        <td className="h-[52px] px-2 text-text-3"><ChevronRight className="size-4" aria-hidden="true" /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
          <div className="hidden min-w-0 lg:block">
            {selected ? <CookRecipeDetail key={selected.id} recipe={selected} /> : (
              <section className="tp-card p-5 text-ui-sm text-text-2">{t.pick}</section>
            )}
          </div>
        </div>
        )}
        </>
      )}
    </div>
  );
}
