"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2 } from "lucide-react";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { parseDecimal } from "@/lib/domain/parse";
import { getPrimaryVenueId } from "@/lib/domain/venue";
import { useOnline } from "@/lib/hooks/useOnline";
import { usePlan } from "@/lib/hooks/usePlan";
import { sr } from "@/lib/i18n/sr";
import {
  saveChecklistTemplate,
  type CachedTemplateSummary,
} from "@/lib/offline/cache";
import { FREE_MAX_TEMPLATES } from "@/lib/plan/entitlements";
import {
  checklistTemplateInsertSchema,
  type ChecklistItemInput,
} from "@/lib/schemas/domain";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils/cn";
import "./ingredient-sheet.css";

type DraftItem = {
  key: string;
  label: string;
  minutes: string;
  group: string;
};

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function emptyItem(): DraftItem {
  return { key: newKey(), label: "", minutes: "", group: "" };
}

export type CreateTemplateSheetProps = {
  open: boolean;
  onClose: () => void;
  venueId?: string | null;
  currentCount: number;
  onCreated?: (template: CachedTemplateSummary) => void;
};

export function CreateTemplateSheet({
  open,
  onClose,
  venueId: venueIdProp,
  currentCount,
  onCreated,
}: CreateTemplateSheetProps) {
  const router = useRouter();
  const online = useOnline(true);
  const { isFree } = usePlan();
  const { showFreeLimit, handleError } = usePlanUi();
  const { toast } = useToast();
  const formId = useId();
  const nameId = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [items, setItems] = useState<DraftItem[]>([emptyItem()]);
  const [nameError, setNameError] = useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  function reset() {
    setName("");
    setItems([emptyItem()]);
    setNameError(undefined);
    setFieldErrors({});
    setFormError(undefined);
  }

  function handleClose() {
    if (loading) return;
    reset();
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    reset();
    const t = window.setTimeout(() => nameRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
  }, [open]);

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
    );
  }

  function removeItem(key: string) {
    setItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.key !== key);
    });
  }

  function addItem() {
    const item = emptyItem();
    setItems((prev) => [...prev, item]);
    window.setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>(
        `input[name="item-label-${item.key}"]`
      );
      el?.focus();
    }, 30);
  }

  const totalMinutes = items.reduce((sum, item) => {
    const n = parseDecimal(item.minutes);
    return sum + (n && n > 0 ? n : 0);
  }, 0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setFieldErrors({});
    setNameError(undefined);

    if (!name.trim()) {
      setNameError("Unesi naziv šablona.");
      nameRef.current?.focus();
      return;
    }

    if (!online) {
      setFormError(sr.create.offline);
      return;
    }

    if (isFree && currentCount >= FREE_MAX_TEMPLATES) {
      showFreeLimit("FREE_LIMIT_TEMPLATES");
      return;
    }

    let venueId = venueIdProp ?? null;
    if (!venueId) {
      venueId = await getPrimaryVenueId();
    }
    if (!venueId) {
      setFormError(sr.create.noVenue);
      return;
    }

    const checklistItems: ChecklistItemInput[] = [];
    const itemErrors: Record<string, string> = {};

    for (const draft of items) {
      const label = draft.label.trim();
      if (!label) {
        itemErrors[`label-${draft.key}`] = sr.auth.errors.required;
        continue;
      }

      let minutes: number | undefined;
      if (draft.minutes.trim()) {
        const parsedMinutes = parseDecimal(draft.minutes);
        if (parsedMinutes === null || parsedMinutes < 0) {
          itemErrors[`minutes-${draft.key}`] = sr.create.invalidNumber;
          continue;
        }
        minutes = parsedMinutes;
      }

      const group = draft.group.trim();
      checklistItems.push({
        id: draft.key,
        label,
        ...(minutes !== undefined ? { minutes } : {}),
        ...(group ? { group } : {}),
      });
    }

    if (Object.keys(itemErrors).length > 0) {
      setFieldErrors(itemErrors);
      return;
    }

    if (checklistItems.length === 0) {
      setFormError(sr.create.template.needItem);
      return;
    }

    const parsed = checklistTemplateInsertSchema.safeParse({
      venue_id: venueId,
      name,
      items: checklistItems,
    });

    if (!parsed.success) {
      setNameError("Unesi naziv šablona.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("checklist_templates")
        .insert({
          venue_id: parsed.data.venue_id,
          name: parsed.data.name,
          items: parsed.data.items as unknown as Json,
        })
        .select("id, venue_id, name, items")
        .single();

      if (error) {
        if (handleError(error)) return;
        const message = error.message?.toLowerCase() ?? "";
        if (
          error.code === "23505" ||
          message.includes("unique") ||
          message.includes("duplicate")
        ) {
          setFormError(sr.create.duplicateName);
          return;
        }
        setFormError(sr.create.genericError);
        return;
      }

      if (!data) {
        setFormError(sr.create.genericError);
        return;
      }

      const summary: CachedTemplateSummary & {
        itemCount?: number;
        totalMinutes?: number;
      } = {
        id: data.id,
        name: data.name,
        venue_id: data.venue_id,
        itemCount: checklistItems.length,
        totalMinutes: Math.round(totalMinutes),
      };

      void saveChecklistTemplate({
        id: data.id,
        name: data.name,
        venue_id: data.venue_id,
        items: checklistItems,
      });

      onCreated?.(summary);
      toast("Šablon sačuvan", "success");
      reset();
      onClose();
      router.refresh();
    } catch (error) {
      if (handleError(error)) return;
      setFormError(sr.create.genericError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Novi šablon smene"
      description="Lista zadataka koju tim prolazi pre servisa."
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="flex items-center gap-2">
            <PrimaryButton
              type="button"
              variant="secondary"
              onClick={handleClose}
              disabled={loading}
            >
              Otkaži
            </PrimaryButton>
            <PrimaryButton
              type="submit"
              form={formId}
              loading={loading}
              leftIcon={<Check className="size-4" aria-hidden="true" />}
            >
              Sačuvaj šablon
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <form id={formId} className="grid gap-6" onSubmit={onSubmit} noValidate>
        <section aria-label="Pregled šablona" data-ready={totalMinutes > 0} className="ing-hero">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="ing-hero-dot" />
            <p className="text-ui-xs font-semibold uppercase tracking-[0.14em] text-text-2">Pregled šablona</p>
          </div>
          <div className="mt-2">
            <p className="text-sm text-text-2">Ukupno vreme</p>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className={cn("text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl", totalMinutes > 0 ? "text-accent" : "text-text-3")}>
                {Math.round(totalMinutes)}
              </span>
              <span className="text-sm font-medium text-text-2">min</span>
            </div>
          </div>
          <dl className="ing-hero-stats">
            <div className="min-w-0">
              <dt className="truncate text-ui-xs text-text-3">Stavke</dt>
              <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-text">{items.filter((item) => item.label.trim()).length} / {items.length}</dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-ui-xs text-text-3">Grupe</dt>
              <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-text">{new Set(items.map((item) => item.group.trim()).filter(Boolean)).size}</dd>
            </div>
          </dl>
        </section>

        <div className="grid gap-2">
          <label className="ing-label" htmlFor={nameId}>
            Naziv šablona
          </label>
            <input
              className="ing-title focus-ring"
              ref={nameRef}
              id={nameId}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameId + "-error" : undefined}
              name="templateName"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
              placeholder="npr. Jutarnja priprema"
              autoComplete="off"
              required
            />
          {nameError ? (
            <p id={nameId + "-error"} role="alert" className="text-ui-sm text-danger">
              {nameError}
            </p>
          ) : null}
        </div>

        <div>
          <div className="mb-3 flex items-center gap-2">
            <h3 className="ing-label">
              Stavke pripreme
            </h3>
            <span className="count-pill">{items.length}</span>
          </div>

          <ul className="flex flex-col gap-3">
            {items.map((item, index) => {
              const rowId = `${formId}-${item.key}`;
              const labelError = fieldErrors[`label-${item.key}`];
              const minutesError = fieldErrors[`minutes-${item.key}`];
              return (
              <li
                key={item.key}
                className={cn(
                  "grid items-center gap-3",
                  "grid-cols-[32px_minmax(0,1fr)_44px]",
                  "min-[720px]:grid-cols-[32px_minmax(0,1fr)_110px_minmax(0,.8fr)_44px]",
                  "max-[720px]:rounded-2xl max-[720px]:border max-[720px]:border-[var(--line)] max-[720px]:bg-[var(--card-2)] max-[720px]:p-3"
                )}
              >
                <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-3 text-ui-xs font-semibold text-text-2">
                  {index + 1}
                </span>
                <div className="contents min-[720px]:contents max-[720px]:col-span-1 max-[720px]:flex max-[720px]:flex-col max-[720px]:gap-2">
                  <div className="grid gap-1">
                    <label className="text-ui-xs text-text-2" htmlFor={`${rowId}-label`}>Naziv stavke</label>
                    <div className="ing-field" data-invalid={labelError ? true : undefined}>
                    <input
                      id={`${rowId}-label`}
                      name={`item-label-${item.key}`}
                      className="min-w-0 flex-1 px-3"
                      aria-invalid={labelError ? true : undefined}
                      aria-describedby={labelError ? `${rowId}-label-error` : undefined}
                      value={item.label}
                      onChange={(e) =>
                        updateItem(item.key, { label: e.target.value })
                      }
                      placeholder="Naziv stavke"
                    />
                    </div>
                    {labelError ? <p id={`${rowId}-label-error`} role="alert" className="text-ui-xs text-danger">{labelError}</p> : null}
                  </div>
                  <div className="grid gap-1">
                    <label className="text-ui-xs text-text-2" htmlFor={`${rowId}-minutes`}>Minuti</label>
                    <div className="ing-field" data-invalid={minutesError ? true : undefined}>
                    <input
                      id={`${rowId}-minutes`}
                      name={`item-minutes-${item.key}`}
                      className="min-w-0 flex-1 px-3"
                      aria-invalid={minutesError ? true : undefined}
                      aria-describedby={minutesError ? `${rowId}-minutes-error` : undefined}
                      type="number"
                      min={0}
                      inputMode="decimal"
                      value={item.minutes}
                      onChange={(e) =>
                        updateItem(item.key, { minutes: e.target.value })
                      }
                      placeholder="Minuti"
                    />
                    </div>
                    {minutesError ? <p id={`${rowId}-minutes-error`} role="alert" className="text-ui-xs text-danger">{minutesError}</p> : null}
                  </div>
                  <div className="grid gap-1">
                    <label className="text-ui-xs text-text-2" htmlFor={`${rowId}-group`}>Grupa (opciono)</label>
                    <div className="ing-field">
                    <input
                      id={`${rowId}-group`}
                      name={`item-group-${item.key}`}
                      className="min-w-0 flex-1 px-3"
                      value={item.group}
                      onChange={(e) =>
                        updateItem(item.key, { group: e.target.value })
                      }
                      placeholder="Grupa (opciono)"
                    />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Ukloni stavku ${index + 1}`}
                  onClick={() => removeItem(item.key)}
                  className={cn(
                    "icon-btn danger",
                    items.length <= 1 && "invisible pointer-events-none"
                  )}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={addItem}
            className={cn(
              "mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong",
              "bg-transparent text-ui-base font-semibold text-text-2",
              "transition-colors hover:border-accent hover:bg-[var(--accent-soft)] hover:text-accent"
            )}
          >
            <Plus className="size-4" aria-hidden="true" />
            Dodaj stavku
          </button>
        </div>

        {formError ? (
          <p role="alert" className="text-ui-sm text-danger">
            {formError}
          </p>
        ) : null}
      </form>
    </BottomSheet>
  );
}
