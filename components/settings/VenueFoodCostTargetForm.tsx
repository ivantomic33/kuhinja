"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SaveBar } from "@/components/settings/SaveBar";
import { useToast } from "@/components/ui/Toast";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import * as sr from "@/lib/i18n/sr";
import { updateVenueFoodCostTargetAction } from "@/lib/venues/actions";
import type { VenueFoodCostTarget } from "@/lib/venues/food-cost-target";

export type VenueFoodCostTargetFormProps = {
  venueId: string;
  venueName: string;
  initial: VenueFoodCostTarget;
  /** Help line under the fields (defaults to the legacy helper). */
  hint?: string;
  /** Chef: RLS allows manager+ only, so the fields are read-only. */
  readOnly?: boolean;
  readOnlyHint?: string;
  /** Hide the "Lokal: {name}" line (the Restoran tab shows the venue card above). */
  hideVenue?: boolean;
};

const copy = sr.settings.foodCostTarget;

function parsePct(value: string): number {
  return Number(value.replace(",", ".").trim());
}

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100).replace(".", ",");
}

const rangeCopy = settingsPagesSr.restoran;

/** Read-only scale (0–60 %, wider if needed): graphite track, gold target band, midpoint marker. SVG % attributes keep it clear of the inline-style CSP. */
function TargetBand({ min, max }: { min: number; max: number }) {
  const valid = Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max > min;
  const scale = Math.max(60, Math.ceil((valid ? max : 0) / 10) * 10);
  const pct = (v: number) => (Math.min(Math.max(v, 0), scale) / scale) * 100;
  const at = (v: number) => `${pct(v)}%`;
  const ticks = [0, scale / 4, scale / 2, (scale * 3) / 4, scale];
  return (
    <div className="stx-band">
      <div className="stx-band-head">
        <div className="stx-band-stat">
          <span>{rangeCopy.targetRange}</span>
          <b>{valid ? `${fmt(min)} – ${fmt(max)} %` : "—"}</b>
        </div>
        <div className="stx-band-stat is-mid">
          <span>{rangeCopy.targetMid}</span>
          <b>{valid ? `${fmt((min + max) / 2)} %` : "—"}</b>
        </div>
      </div>
      <svg className="stx-band-svg" width="100%" height="36" aria-hidden="true">
        <rect className="stx-band-track" x="0" y="8" width="100%" height="8" rx="4" />
        {valid ? (
          <>
            <rect className="stx-band-fill" x={at(min)} y="8" width={`${pct(max) - pct(min)}%`} height="8" rx="4" />
            <circle className="stx-band-mid" cx={at((min + max) / 2)} cy="12" r="5" />
          </>
        ) : null}
        {ticks.map((t, i) => (
          <text
            key={t}
            className="stx-band-tick"
            x={at(t)}
            y="33"
            textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
          >
            {fmt(t)}%
          </text>
        ))}
      </svg>
    </div>
  );
}

/** "Ciljni trošak namirnica" — min–max band for the active (first) venue. */
export function VenueFoodCostTargetForm({
  venueId,
  venueName,
  initial,
  hint = copy.helper,
  readOnly = false,
  readOnlyHint,
  hideVenue = false,
}: VenueFoodCostTargetFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [saved, setSaved] = useState({ min: String(initial.min), max: String(initial.max) });
  const [min, setMin] = useState(String(initial.min));
  const [max, setMax] = useState(String(initial.max));
  const dirty = !readOnly && (min.trim() !== saved.min || max.trim() !== saved.max);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    setError(undefined);
    setLoading(true);
    try {
      const result = await updateVenueFoodCostTargetAction({ venueId, min: parsePct(min), max: parsePct(max) });
      if ("error" in result) {
        setError(
          result.error.code === "VALIDATION_ERROR"
            ? result.error.message
            : result.error.code === "FORBIDDEN"
              ? copy.forbidden
              : copy.error,
        );
        return;
      }
      setMin(String(result.data.min));
      setMax(String(result.data.max));
      setSaved({ min: String(result.data.min), max: String(result.data.max) });
      toast(copy.saved, "success");
      router.refresh();
    } catch {
      setError(copy.error);
    } finally {
      setLoading(false);
    }
  }

  const minN = parsePct(min);
  const maxN = parsePct(max);
  // Non-blocking hint; the server action still validates on save.
  const inverted = min.trim() !== "" && max.trim() !== "" && Number.isFinite(minN) && Number.isFinite(maxN) && minN >= maxN;
  const describedBy = ["target-food-cost-help", inverted ? "target-food-cost-invalid" : null, error ? "target-food-cost-error" : null]
    .filter(Boolean)
    .join(" ");

  return (
    <form id="st-target-form" onSubmit={onSubmit} noValidate className="grid gap-4">
      {hideVenue ? null : <p className="text-ui-sm text-text-2">{copy.venue(venueName)}</p>}
      <div className={hideVenue ? "grid grid-cols-2 gap-3" : "grid max-w-md grid-cols-2 gap-3"}>
        <div>
          <label className="field-label" htmlFor="target-food-cost-min">{copy.from}</label>
          <div className="field-input">
            <input
              id="target-food-cost-min"
              inputMode="decimal"
              value={min}
              readOnly={readOnly}
              onChange={(event) => { setMin(event.target.value); setError(undefined); }}
              aria-invalid={error || inverted ? true : undefined}
              aria-describedby={describedBy}
            />
            <span className="text-text-2" aria-hidden="true">%</span>
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="target-food-cost-max">{copy.to}</label>
          <div className="field-input">
            <input
              id="target-food-cost-max"
              inputMode="decimal"
              value={max}
              readOnly={readOnly}
              onChange={(event) => { setMax(event.target.value); setError(undefined); }}
              aria-invalid={error || inverted ? true : undefined}
              aria-describedby={describedBy}
            />
            <span className="text-text-2" aria-hidden="true">%</span>
          </div>
        </div>
      </div>
      {inverted ? <p id="target-food-cost-invalid" className="stx-error">{rangeCopy.targetInvalid}</p> : null}
      <TargetBand min={minN} max={maxN} />
      <p id="target-food-cost-help" className="stx-note">{hint}</p>
      {readOnly && readOnlyHint ? <p className="stx-note">{readOnlyHint}</p> : null}
      {error ? <p id="target-food-cost-error" role="alert" className="stx-error">{error}</p> : null}
      <SaveBar
        dirty={dirty}
        loading={loading}
        formId="st-target-form"
        onDiscard={() => { setMin(saved.min); setMax(saved.max); setError(undefined); }}
      />
    </form>
  );
}
