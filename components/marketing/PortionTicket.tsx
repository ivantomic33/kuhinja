import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

// Figures mirror the recipe shown in /landing/pileca-supa.webp.
const EXAMPLE = { cost: "200,00", foodCost: "30%", priceWithVat: "800,00 din" } as const;

type PortionTicketProps = {
  className?: string;
  /** Live variant (hero): animated figures and a change note. Defaults to the static example. */
  cost?: ReactNode;
  foodCost?: ReactNode;
  note?: ReactNode;
  changed?: boolean;
};

/** "Primer obračuna" receipt used on the landing hero and the auth pages. */
export function PortionTicket({ className, cost = EXAMPLE.cost, foodCost = EXAMPLE.foodCost, note, changed = false }: PortionTicketProps) {
  const rows = [
    { label: "Trošak namirnica", value: foodCost, live: true },
    { label: "Cena sa PDV-om", value: EXAMPLE.priceWithVat, live: false },
  ];
  return (
    <div
      data-changed={changed ? "" : undefined}
      className={cn("landing-ticket rounded-t-lg border border-b-0 border-border-strong bg-surface-2 px-4 pb-5 pt-3.5", className)}
    >
      <p className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
        <span className="whitespace-nowrap">Primer obračuna</span>
        <span aria-hidden="true" className="whitespace-nowrap tabular-nums">1 porcija</span>
      </p>
      <p className="mt-2 flex items-center justify-between gap-2 text-sm text-text-2">
        <span>Pileća supa · trošak porcije</span>
        {note}
      </p>
      <p className="landing-ticket-cost mt-0.5 text-ui-3xl font-semibold tracking-tight tabular-nums text-accent">
        {cost} <span className="text-base font-medium text-text-2">din</span>
      </p>
      <dl className="landing-rule mt-3 grid gap-1.5 pt-3 text-sm">
        {rows.map(({ label, value, live }) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-text-2">{label}</dt>
            <dd className={cn("font-semibold tabular-nums text-text", live && "landing-ticket-value")}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
