import { meterTone } from "@/components/ui/UsageStrip";
import { isUnlimited } from "@/lib/plan/entitlements";
import { usageValue, type PlanUsageRow } from "@/lib/plan/usage-server";

/** Settings meters: SVG % widths (no inline style, CSP-safe); unlimited rows show only the count ("12 · bez limita"). */
function UsageMeters({ title, rows }: { title: string; rows: PlanUsageRow[] }) {
  return (
    <ul className="stx-meters" aria-label={title}>
      {rows.map((row) => {
        const capped = !isUnlimited(row.max) && row.max > 0;
        const used = row.used ?? 0;
        const pct = capped ? Math.min(100, (used / row.max) * 100) : 0;
        return (
          <li key={row.key}>
            <div className="stx-meter-head">
              <span>{row.label}</span>
              <b>{usageValue(row)}</b>
            </div>
            {capped ? (
              <svg
                className="stx-meter"
                width="100%"
                height="6"
                role="progressbar"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={row.max}
                aria-valuenow={Math.min(used, row.max)}
              >
                <rect className="stx-meter-track" x="0" y="0" width="100%" height="6" rx="3" />
                {pct > 0 ? (
                  <rect className="stx-meter-fill" data-tone={meterTone(used, row.max)} x="0" y="0" width={`${Math.max(pct, 2)}%`} height="6" rx="3" />
                ) : null}
              </svg>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** "Iskorišćenost" bars shared by Premium and Paket i naplata (§9.11). */
export function PlanUsageCard({ title, rows, variant = "card", hideTitle = false }: { title: string; rows: PlanUsageRow[]; variant?: "card" | "tiles" | "meters"; hideTitle?: boolean }) {
  if (variant === "meters") return <UsageMeters title={title} rows={rows} />;
  const tiles = variant === "tiles";
  return (
    <section className={tiles ? "prem-usage" : "tp-card st-card"} aria-label={title}>
      <h2 className={hideTitle ? "sr-only" : tiles ? "prem-usage-title" : "st-card-title"}>{title}</h2>
      <ul className={tiles ? "prem-usage-grid" : "st-usage"}>
        {rows.map((row) => {
          const capped = !isUnlimited(row.max) && row.max > 0;
          const used = row.used ?? 0;
          const tone = capped ? meterTone(used, row.max) : "ok";
          const pct = capped ? Math.min(100, (used / row.max) * 100) : 0;
          return (
            <li key={row.key}>
              <div className="st-usage-head">
                <span>{row.label}</span>
                <b className="tabular-nums">{usageValue(row)}</b>
              </div>
              {!capped && tiles ? <span className="tp-meter-bar" aria-hidden="true" /> : null}
              {capped ? (
                <span className="tp-meter-bar" role="progressbar" aria-label={row.label} aria-valuemin={0} aria-valuemax={row.max} aria-valuenow={Math.min(used, row.max)}>
                  <span style={{ width: `${pct}%`, background: tone === "full" ? "var(--danger)" : tone === "near" ? "var(--warning)" : undefined }} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
