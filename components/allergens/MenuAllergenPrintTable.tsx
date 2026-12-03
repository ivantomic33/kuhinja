"use client";

import { Printer } from "lucide-react";
import { AllergenUpgradePlaceholder } from "@/components/allergens/AllergenUpgradePlaceholder";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { ALLERGEN_CATALOG } from "@/lib/allergens/catalog";
import type { MenuAllergenRecipe } from "@/lib/allergens/menu";
import { presenceAriaLabel, presenceSymbol } from "@/lib/allergens/matrix";
import { ALLERGEN_NOTICE } from "@/lib/allergens/notice";
import { sr } from "@/lib/i18n/sr";

const T = sr.allergens;

export function MenuAllergenPrintTable({
  recipes,
  error,
}: {
  recipes: MenuAllergenRecipe[];
  error?: "locked" | "failed";
}) {
  return (
    <section className="allergen-print-page flex min-w-0 flex-col gap-4">
      <PageHeader
        title={T.menuTitle}
        lead={[T.menuLead]}
        primary={
          recipes.length > 0 && !error ? (
            <PrimaryButton
              type="button"
              leftIcon={<Printer className="size-4" aria-hidden="true" />}
              onClick={() => window.print()}
            >
              {T.print}
            </PrimaryButton>
          ) : undefined
        }
      />

      {error === "locked" ? (
        <AllergenUpgradePlaceholder />
      ) : error === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          {T.menuLoadFailed}
        </p>
      ) : recipes.length === 0 ? (
        <p className="text-sm text-text-2">{T.menuEmpty}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="allergen-print-table min-w-max border-collapse text-left text-ui-sm">
              <caption className="sr-only">{T.menuTitle}</caption>
              <thead>
                <tr className="border-b border-border-strong">
                  <th scope="col" className="px-2 py-2 font-semibold text-text">
                    {T.recipeCol}
                  </th>
                  {ALLERGEN_CATALOG.map((entry) => (
                    <th
                      key={entry.code}
                      scope="col"
                      title={entry.label}
                      className="px-2 py-2 text-center font-semibold text-text"
                    >
                      <span className="sr-only">{entry.label}</span>
                      <span aria-hidden="true" className="tabular-nums">
                        {entry.uredba}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recipes.map((recipe) => (
                  <tr key={recipe.id} className="border-b border-border">
                    <th scope="row" className="max-w-64 px-2 py-2 font-medium text-text">
                      {recipe.name}
                    </th>
                    {ALLERGEN_CATALOG.map((entry) => {
                      const presence = recipe.totals[entry.code] ?? null;
                      return (
                        <td
                          key={entry.code}
                          className="px-2 py-2 text-center tabular-nums"
                          aria-label={`${recipe.name}: ${entry.label} — ${presenceAriaLabel(presence)}`}
                        >
                          {presenceSymbol(presence) || "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-text-2">{T.printLegend}</p>
          <ol className="allergen-print-key grid gap-x-4 gap-y-1 text-xs text-text-2 sm:grid-cols-2">
            {ALLERGEN_CATALOG.map((entry) => (
              <li key={entry.code}>
                {entry.uredba}. {entry.label}
              </li>
            ))}
          </ol>
          <p className="text-xs text-text-2">{ALLERGEN_NOTICE}</p>
        </>
      )}
    </section>
  );
}
