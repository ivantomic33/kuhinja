"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { SaveBar } from "@/components/settings/SaveBar";
import { useToast } from "@/components/ui/Toast";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { updateVenueNameAction } from "@/lib/venues/actions";

const copy = settingsPagesSr.restoran;

/** "Osnovni podaci": Naziv lokala (manager+ editable, chef read-only — D14) + Valuta read-only. */
export function VenueNameForm({ venueId, initialName, canEdit }: { venueId: string; initialName: string; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [saved, setSaved] = useState(initialName);
  const [name, setName] = useState(initialName);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const dirty = canEdit && name.trim() !== saved;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    setLoading(true);
    setError(undefined);
    try {
      const result = await updateVenueNameAction({ venueId, name });
      if ("error" in result) {
        setError(result.error.message || copy.renameErrors.failed);
        return;
      }
      setSaved(result.data.name);
      setName(result.data.name);
      toast(settingsPagesSr.saveBar.saved, "success");
      router.refresh();
    } catch {
      setError(copy.renameErrors.failed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form id="st-venue-form" onSubmit={onSubmit} noValidate className="stx-fields is-2">
      <div>
        <label className="field-label" htmlFor="st-venue-name">{copy.venueName}</label>
        <div className="field-input">
          <input
            id="st-venue-name"
            value={name}
            maxLength={80}
            readOnly={!canEdit}
            aria-readonly={!canEdit || undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "st-venue-error" : !canEdit ? "st-venue-ro" : undefined}
            onChange={(event) => { setName(event.target.value); setError(undefined); }}
          />
        </div>
        {!canEdit ? <p id="st-venue-ro" className="stx-note">{copy.venueNameReadOnly}</p> : null}
        {error ? <p id="st-venue-error" role="alert" className="stx-error">{error}</p> : null}
      </div>
      <div>
        <label className="field-label" htmlFor="st-venue-currency">{copy.currency}</label>
        <div className="field-input is-locked">
          <input id="st-venue-currency" value={copy.currencyValue} readOnly aria-readonly="true" aria-describedby="st-venue-currency-hint" />
          <span className="stx-lock"><Lock aria-hidden="true" />{copy.currencyLocked}</span>
        </div>
        <p id="st-venue-currency-hint" className="stx-note">{copy.currencyHint}</p>
      </div>
      <SaveBar dirty={dirty} loading={loading} formId="st-venue-form" onDiscard={() => { setName(saved); setError(undefined); }} />
    </form>
  );
}
