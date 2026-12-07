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

/** Card "Poruka dobavljaču": editable template with placeholder chips and a live preview. */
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

  return (
    <form id="st-po-template-form" onSubmit={onSubmit} noValidate className="grid gap-4 lg:grid-cols-2">
      <div className="grid content-start gap-2">
        <label className="field-label" htmlFor="st-po-template">{copy.poTemplateLabel}</label>
        <textarea
          ref={textRef}
          id="st-po-template"
          className="focus-ring min-h-56 w-full resize-y rounded-[10px] border border-border-strong bg-surface-2 px-3 py-2.5 font-mono text-ui-sm leading-relaxed text-text"
          value={value}
          maxLength={2000}
          readOnly={!canEdit}
          aria-readonly={!canEdit || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "st-po-template-error" : !canEdit ? "st-po-template-ro" : "st-po-template-hint"}
          onChange={(event) => { setValue(event.target.value); setError(undefined); }}
        />
        {canEdit ? (
          <div id="st-po-template-hint" className="flex flex-wrap items-center gap-1.5">
            <span className="text-ui-xs text-text-3">{copy.poTemplateHint}</span>
            {PO_TEMPLATE_PLACEHOLDERS.map((token) => (
              <button
                key={token}
                type="button"
                className="focus-ring inline-flex min-h-8 items-center rounded-full border border-border-strong px-2.5 text-ui-xs font-semibold text-text hover:border-accent hover:text-accent"
                onClick={() => insert(token)}
              >
                {copy.poTemplateTokens[token]}
              </button>
            ))}
            {value !== DEFAULT_PO_TEMPLATE ? (
              <button
                type="button"
                className="focus-ring ml-auto inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-ui-xs font-semibold text-text-2 hover:text-text"
                onClick={() => { setValue(DEFAULT_PO_TEMPLATE); setError(undefined); }}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />{copy.poTemplateReset}
              </button>
            ) : null}
          </div>
        ) : (
          <p id="st-po-template-ro" className="text-ui-xs text-text-3">{copy.poTemplateReadOnly}</p>
        )}
        {error ? <p id="st-po-template-error" role="alert" className="text-ui-sm text-danger">{error}</p> : null}
      </div>
      <div className="grid content-start gap-2">
        <p className="field-label">{copy.poTemplatePreview}</p>
        <div className="po-msg-preview" aria-live="polite">{preview}</div>
      </div>
      <SaveBar dirty={dirty} loading={loading} formId="st-po-template-form" onDiscard={() => { setValue(saved); setError(undefined); }} />
    </form>
  );
}
