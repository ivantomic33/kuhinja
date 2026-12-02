import { cn } from "@/lib/utils/cn";

// Figures mirror the recipe shown in /landing/pileca-supa.webp.
const exampleRows = [
  { label: "Food cost", value: "30%" },
  { label: "Cena sa PDV-om", value: "800,00 din" },
] as const;

/** "Primer obračuna" receipt used on the landing hero and the auth pages. */
export function PortionTicket({ className }: { className?: string }) {
  return (
    <div className={cn("landing-ticket rounded-t-lg border border-b-0 border-border-strong bg-surface-2 px-4 pb-5 pt-3.5", className)}>
      <p className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
        <span className="whitespace-nowrap">Primer obračuna</span>
        <span aria-hidden="true" className="whitespace-nowrap tabular-nums">1 porcija</span>
      </p>
      <p className="mt-2 text-sm text-text-2">Pileća supa · trošak porcije</p>
      <p className="mt-0.5 text-ui-3xl font-semibold tracking-tight tabular-nums text-accent">
        200,00 <span className="text-base font-medium text-text-2">din</span>
      </p>
      <dl className="landing-rule mt-3 grid gap-1.5 pt-3 text-sm">
        {exampleRows.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-text-2">{label}</dt>
            <dd className="font-semibold tabular-nums text-text">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
