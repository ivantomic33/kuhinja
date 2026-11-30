"use client";

import { Fragment, useMemo, useState } from "react";
import { COMPARE_GROUPS, type CompareRow, type PlanKey } from "@/lib/billing/compare";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils/cn";

const PLANS: { key: PlanKey; label: string }[] = [
  { key: "free", label: "Free" },
  { key: "starter", label: "Starter" },
  { key: "pro", label: "Pro" },
  { key: "team", label: "Team" },
  { key: "business", label: "Business" },
];

function renderCell(value: string | boolean) {
  if (value === true) {
    return (
      <span className="font-semibold text-success" aria-label="Uključeno">
        ✓
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="text-text-3" aria-label="Nije uključeno">
        −
      </span>
    );
  }
  return <span aria-label={String(value)}>{value}</span>;
}

function FeatureLabel({ row }: { row: CompareRow }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>{row.label}</span>
      {row.badge ? <Badge variant="accent">{row.badge}</Badge> : null}
      {row.note ? <span className="text-xs font-semibold text-text-3">{row.note}</span> : null}
    </span>
  );
}

export function PlanCompare() {
  return (
    <div id="poredjenje" className="scroll-mt-[88px]">
      <PlanCompareDesktop />
      <PlanCompareMobile />
    </div>
  );
}

export function PlanCompareDesktop() {
  return (
    <section
      aria-labelledby="compare-title"
      className="premium-compare-table mt-4 max-[860px]:hidden"
    >
      <div className="mb-5 text-center">
        <h2 id="compare-title" className="text-ui-kpi font-semibold tracking-tight text-text">
          Poređenje paketa
        </h2>
        <p className="mt-2 text-sm text-text-2">
          Šta dobijaš u Free, Starter, Pro, Team i Business paketu.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-[var(--shadow)]">
        <table className="w-full min-w-[720px] table-fixed border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-border">
              <th className="w-[32%] px-4 py-3 text-left font-semibold text-text" scope="col">
                Funkcija
              </th>
              {PLANS.map((plan) => (
                <th
                  key={plan.key}
                  scope="col"
                  className={cn(
                    "px-2 py-3 text-center font-semibold text-text",
                    plan.key === "pro" && "bg-[var(--accent-soft)] border-t-2 border-t-accent",
                  )}
                >
                  {plan.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE_GROUPS.map((group) => (
              <Fragment key={group.title}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={6}
                    className="bg-surface-2 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.06em] text-text-2"
                  >
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={`${group.title}-${row.label}`} className="border-t border-border">
                    <th scope="row" className="px-4 py-2.5 text-left font-normal text-text">
                      <FeatureLabel row={row} />
                    </th>
                    {PLANS.map((plan) => (
                      <td
                        key={plan.key}
                        className={cn(
                          "px-2 py-2.5 text-center",
                          plan.key === "pro" && "bg-[var(--accent-soft)]",
                        )}
                      >
                        {renderCell(row.values[plan.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-center text-sm text-text-2">
        Free plan je besplatan zauvek. Paket menjaš ili otkazuješ u Podešavanjima.
        <a href="#plans" className="ml-3 font-semibold text-text underline-offset-2 hover:underline">
          Nazad na pakete
        </a>
      </p>
    </section>
  );
}

export function PlanCompareMobile() {
  const [planA, setPlanA] = useState<PlanKey>("starter");
  const [planB, setPlanB] = useState<PlanKey>("pro");
  const [onlyDiff, setOnlyDiff] = useState(false);

  const labelA = PLANS.find((plan) => plan.key === planA)?.label ?? planA;
  const labelB = PLANS.find((plan) => plan.key === planB)?.label ?? planB;

  const filteredGroups = useMemo(
    () =>
      COMPARE_GROUPS.map((group) => ({
        ...group,
        rows: group.rows.filter((row) => {
          if (!onlyDiff) return true;
          return row.values[planA] !== row.values[planB];
        }),
      })).filter((group) => group.rows.length > 0),
    [onlyDiff, planA, planB],
  );

  return (
    <section
      aria-labelledby="compare-mobile-title"
      className="mt-8 scroll-mt-[88px] min-[861px]:hidden"
    >
      <div className="mb-4">
        <h2 id="compare-mobile-title" className="text-ui-kpi font-semibold tracking-tight text-text">
          Poređenje paketa
        </h2>
        <p className="mt-2 text-sm text-text-2">Izaberi dva paketa i vidi razlike.</p>
      </div>

      <div className="sticky top-[72px] z-10 space-y-3 border-b border-border bg-background/95 pb-4 backdrop-blur-md">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-text-3">
            Paket A
            <select
              value={planA}
              onChange={(event) => setPlanA(event.target.value as PlanKey)}
              className="focus-ring mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text"
            >
              {PLANS.map((plan) => (
                <option key={plan.key} value={plan.key}>
                  {plan.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-text-3">
            Paket B
            <select
              value={planB}
              onChange={(event) => setPlanB(event.target.value as PlanKey)}
              className="focus-ring mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text"
            >
              {PLANS.map((plan) => (
                <option key={plan.key} value={plan.key}>
                  {plan.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex min-h-11 items-center gap-3 text-sm text-text">
          <input
            type="checkbox"
            role="switch"
            checked={onlyDiff}
            onChange={(event) => setOnlyDiff(event.target.checked)}
            className="size-5 accent-[var(--accent)]"
          />
          Samo razlike
        </label>

        <p className="text-sm text-text-2">
          Upoređuješ <span className="font-semibold text-text">{labelA}</span> i{" "}
          <span className="font-semibold text-text">{labelB}</span>
        </p>
      </div>

      {filteredGroups.length === 0 ? (
        <p className="mt-6 text-sm text-text-2">Nema razlika između izabranih paketa.</p>
      ) : (
        filteredGroups.map((group) => (
          <div key={group.title} className="mt-6">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-text-2">
              {group.title}
            </h3>
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-2 border-b border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-text-2">
                <span>Funkcija</span>
                <span className="text-center">{labelA}</span>
                <span className="text-center">{labelB}</span>
              </div>
              {group.rows.map((row) => {
                const different = row.values[planA] !== row.values[planB];
                return (
                  <div
                    key={row.label}
                    className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-2 border-t border-border px-3 py-2.5 text-sm"
                  >
                    <div className="text-text">
                      <FeatureLabel row={row} />
                    </div>
                    <div className="text-center">{renderCell(row.values[planA])}</div>
                    <div
                      className={cn(
                        "rounded-md text-center",
                        different && "bg-[var(--accent-soft-faint)]",
                      )}
                    >
                      {renderCell(row.values[planB])}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      <p className="mt-6 text-center text-sm text-text-2">
        Free plan je besplatan zauvek.
        <a href="#plans" className="ml-3 font-semibold text-text underline-offset-2 hover:underline">
          Nazad na pakete
        </a>
      </p>
    </section>
  );
}
