"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { SaveBar } from "@/components/settings/SaveBar";
import { useToast } from "@/components/ui/Toast";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { DEFAULT_PO_TEMPLATE, PO_TEMPLATE_PLACEHOLDERS, formatPurchaseOrderText } from "@/lib/purchase-orders/text";
import { updatePoMessageTemplateAction } from "@/lib/venues/actions";

const copy = settingsPagesSr.restoran;

/** "Poruka dobavljaču": template editor with a variable toolbar and a live preview on sample data. */
export function PoMessageTemplateForm({
  venueId,
  venueName,
  initialTemplate,
  canEdit,
}: {
  venueId: string;
  venueName: string;
  initialTemplate: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const initial = initialTemplate ?? DEFAULT_PO_TEMPLATE;
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const dirty = canEdit && value !== saved;

  const preview = formatPurchaseOrderText(
    {
      workspaceName: venueName,
      orderNumber: 12,
      status: "nacrt",
      supplierName: "Mesara Jović",
      createdAt: new Date(),
      lines: [
        { name: "Kulen", qty: 5, unit: "kg" },
        { name: "Pavlaka", qty: 3, unit: "l" },
      ],
    },
    value,
  );

  function insert(token: string) {
    const el = textRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    setValue(next);
    setError(undefined);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    if (value.length > 2000) {
      setError(copy.poTemplateTooLong);
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      // Saving the default text stores null, so future default changes still apply.
      const result = await updatePoMessageTemplateAction({ venueId, template: value === DEFAULT_PO_TEMPLATE ? "" : value });
      if ("error" in result) {
        setError(result.error.message || copy.renameErrors.failed);
        return;
      }
      const next = result.data.template ?? DEFAULT_PO_TEMPLATE;
      setSaved(next);
      setValue(next);
      toast(settingsPagesSr.saveBar.saved, "success");
      router.refresh();
    } catch {
      setError(copy.renameErrors.failed);
    } finally {
      setLoading(false);
    }
  }

  const near = value.length > 1800;

  return (
    <form id="st-po-template-form" onSubmit={onSubmit} noValidate className="stx-po">
      <div className="stx-po-pane">
        <div className="stx-po-bar">
          <label className="field-label" htmlFor="st-po-template">{copy.poTemplateLabel}</label>
          <span className={near ? "stx-po-count is-near" : "stx-po-count"} aria-hidden="true">{copy.poTemplateCount(value.length)}</span>
        </div>
        {canEdit ? (
          <div id="st-po-template-hint" className="stx-po-tools" role="group" aria-label={copy.poTemplateHint}>
            <span className="stx-po-tools-label">{copy.poTemplateHint}</span>
            {PO_TEMPLATE_PLACEHOLDERS.map((token) => (
              <button key={token} type="button" className="stx-token focus-ring" onClick={() => insert(token)}>
                {copy.poTemplateTokens[token]}
              </button>
            ))}
            {value !== DEFAULT_PO_TEMPLATE ? (
              <button
                type="button"
                className="stx-token is-plain focus-ring ml-auto"
                onClick={() => { setValue(DEFAULT_PO_TEMPLATE); setError(undefined); }}
              >
                <RotateCcw aria-hidden="true" />{copy.poTemplateReset}
              </button>
            ) : null}
          </div>
        ) : null}
        <textarea
          ref={textRef}
          id="st-po-template"
          className="stx-po-editor"
          value={value}
          maxLength={2000}
          readOnly={!canEdit}
          aria-readonly={!canEdit || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "st-po-template-error" : !canEdit ? "st-po-template-ro" : "st-po-template-hint"}
          onChange={(event) => { setValue(event.target.value); setError(undefined); }}
        />
        {!canEdit ? <p id="st-po-template-ro" className="stx-note">{copy.poTemplateReadOnly}</p> : null}
        {error ? <p id="st-po-template-error" role="alert" className="stx-error">{error}</p> : null}
      </div>
      <div className="stx-po-pane">
        <div className="stx-po-bar">
          <p className="field-label">{copy.poTemplatePreview}</p>
          <span className="stx-badge">{copy.poTemplateSample}</span>
        </div>
        {/* Text node only (pre-wrap): template text is never parsed as HTML. */}
        <div className="stx-po-preview" aria-live="polite">{preview}</div>
        <p className="stx-note">{copy.poTemplateSampleNote}</p>
      </div>
      <SaveBar dirty={dirty} loading={loading} formId="st-po-template-form" onDiscard={() => { setValue(saved); setError(undefined); }} />
    </form>
  );
}
