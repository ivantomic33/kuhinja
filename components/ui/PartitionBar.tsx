import { cn } from "@/lib/utils/cn";

export type PartitionSegment = {
  key: string;
  label: string;
  value: number;
  /** Optional right-hand text in the legend (e.g. formatted amount). */
  detail?: string;
};

export type PartitionBarProps = {
  segments: PartitionSegment[];
  /** Accessible name for the whole bar. */
  ariaLabel: string;
  className?: string;
  /** Show the labelled legend under the bar (default true). */
  legend?: boolean;
};

/** Accent first, then neutral steps so the largest share stays the focal point. */
const SEGMENT_COLORS = [
  "var(--accent)",
  "color-mix(in srgb, var(--accent) 55%, var(--surface-3))",
  "var(--text-3)",
  "var(--border-strong)",
  "var(--surface-3)",
];

const pctFormat = new Intl.NumberFormat("sr-Latn", { maximumFractionDigits: 1 });

/**
 * Horizontal share bar: proportional segments with a labelled legend.
 * Segments are sorted largest first; zero/negative values are dropped.
 */
export function PartitionBar({ segments, ariaLabel, className, legend = true }: PartitionBarProps) {
  const rows = segments.filter((s) => Number.isFinite(s.value) && s.value > 0).sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, s) => sum + s.value, 0);
  if (total <= 0) return null;

  const withPct = rows.map((s, i) => ({
    ...s,
    pct: (s.value / total) * 100,
    color: SEGMENT_COLORS[Math.min(i, SEGMENT_COLORS.length - 1)]!,
  }));

  return (
    <figure className={cn("tp-partition", className)} aria-label={ariaLabel}>
      <div className="tp-partition-bar" aria-hidden="true">
        {withPct.map((s) => (
          <span key={s.key} style={{ flexGrow: s.value, background: s.color }} title={`${s.label} · ${pctFormat.format(s.pct)}%`} />
        ))}
      </div>
      {legend ? (
        <ul className="tp-partition-legend">
          {withPct.map((s) => (
            <li key={s.key}>
              <span className="tp-partition-dot" style={{ background: s.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <span className="shrink-0 tabular-nums text-text">{pctFormat.format(s.pct)}%</span>
              {s.detail ? <span className="shrink-0 tabular-nums">{s.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
