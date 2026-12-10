"use client";

import { useEffect } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";

const copy = settingsPagesSr.saveBar;

/**
 * Sticky "Imaš nesačuvane izmene" bar. Rendered only while a form is dirty;
 * warns on tab close / reload via `beforeunload`. `data-unsaved` arms
 * UnsavedChangesGuard for in-app links.
 */
export function SaveBar({
  dirty,
  loading = false,
  formId,
  onDiscard,
}: {
  dirty: boolean;
  loading?: boolean;
  formId: string;
  onDiscard: () => void;
}) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!dirty) return null;
  return (
    <div className="stx-savebar" role="region" aria-label={copy.text} data-unsaved="">
      <span className="stx-savebar-msg">
        <span className="stx-savebar-dot" aria-hidden="true" />
        {copy.text}
      </span>
      <div className="stx-savebar-acts">
        <PrimaryButton type="button" variant="ghost" size="sm" disabled={loading} onClick={onDiscard}>
          {copy.discard}
        </PrimaryButton>
        <PrimaryButton type="submit" form={formId} size="sm" loading={loading}>
          {copy.save}
        </PrimaryButton>
      </div>
    </div>
  );
}
