"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SaveBar } from "@/components/settings/SaveBar";
import { useToast } from "@/components/ui/Toast";
import { sr } from "@/lib/i18n/sr";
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
              aria-invalid={error ? true : undefined}
              aria-describedby="target-food-cost-help"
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
              aria-invalid={error ? true : undefined}
              aria-describedby="target-food-cost-help"
            />
            <span className="text-text-2" aria-hidden="true">%</span>
          </div>
        </div>
      </div>
      <p id="target-food-cost-help" className="text-ui-sm text-text-2">{hint}</p>
      {readOnly && readOnlyHint ? <p className="text-ui-xs text-text-3">{readOnlyHint}</p> : null}
      {error ? <p role="alert" className="text-ui-sm text-danger">{error}</p> : null}
      <SaveBar
        dirty={dirty}
        loading={loading}
        formId="st-target-form"
        onDiscard={() => { setMin(saved.min); setMax(saved.max); setError(undefined); }}
      />
    </form>
  );
}
