"use client";

import { useState } from "react";
import { setMarketingConsent } from "@/lib/legal/actions";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";

const copy = settingsPagesSr.nalog;

/** Optional marketing email consent: give or withdraw in one tap (GDPR/ZZPL). */
export function MarketingConsentSwitch({ initialOptIn }: { initialOptIn: boolean }) {
  const [optIn, setOptIn] = useState(initialOptIn);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function toggle() {
    if (saving) return;
    const next = !optIn;
    setSaving(true);
    setError(undefined);
    try {
      const result = await setMarketingConsent({ optIn: next });
      if ("error" in result) setError(copy.marketingError);
      else setOptIn(next);
    } catch {
      setError(copy.marketingError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li>
      <span className="tb-nm">
        <b id="st-marketing">{copy.marketing}</b>
        <small id="st-marketing-hint">{copy.marketingHint}</small>
        {error ? <small role="alert" className="text-danger">{error}</small> : null}
      </span>
      <button
        type="button"
        role="switch"
        className="tp-sw focus-ring shrink-0"
        aria-checked={optIn}
        aria-labelledby="st-marketing"
        aria-describedby="st-marketing-hint"
        aria-busy={saving}
        disabled={saving}
        onClick={() => { void toggle(); }}
      />
    </li>
  );
}
