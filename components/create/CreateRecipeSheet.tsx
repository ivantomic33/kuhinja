"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RecipeFormFields } from "@/components/create/RecipeFormFields";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { parseDecimal } from "@/lib/domain/parse";
import { getPrimaryVenueId } from "@/lib/domain/venue";
import { useOnline } from "@/lib/hooks/useOnline";
import { usePlan } from "@/lib/hooks/usePlan";
import * as sr from "@/lib/i18n/sr";
import {
  saveRecentRecipes,
  type CachedRecipe,
} from "@/lib/offline/cache";
import { createRecipeAction } from "@/lib/plan/actions";
import { canCreateRecipe } from "@/lib/plan/entitlements";
import { getFreeLimitCode } from "@/lib/plan/free-limit";
import { recipeInsertSchema } from "@/lib/schemas/domain";

export type CreatedRecipeSummary = {
  id: string;
  name: string;
  venue_id: string;
  portions: number;
  selling_price: number;
  description?: string | null;
};

export type CreateRecipeSheetProps = {
  open: boolean;
  onClose: () => void;
  venueId?: string | null;
  currentCount: number;
  onCreated?: (recipe: CreatedRecipeSummary) => void;
};

export function CreateRecipeSheet({
  open,
  onClose,
  venueId: venueIdProp,
  currentCount,
  onCreated,
}: CreateRecipeSheetProps) {
  const router = useRouter();
  const formId = useId();
  const online = useOnline(true);
  const { plan } = usePlan();
  const { showFreeLimit, handleError } = usePlanUi();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [portions, setPortions] = useState("1");
  const [sellingPrice, setSellingPrice] = useState("0");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  function reset() {
    setName("");
    setDescription("");
    setPortions("1");
    setSellingPrice("0");
    setFieldErrors({});
    setFormError(undefined);
  }

  function handleClose() {
    if (loading) return;
    reset();
    onClose();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setFieldErrors({});

    if (!online) {
      setFormError(sr.create.offline);
      return;
    }

    if (!canCreateRecipe(plan, currentCount)) {
      showFreeLimit("FREE_LIMIT_RECIPES");
      return;
    }

    const portionsValue = parseDecimal(portions);
    const priceValue = parseDecimal(sellingPrice);

    if (portionsValue === null || portionsValue <= 0) {
      setFieldErrors({ portions: sr.create.invalidNumber });
      return;
    }
    if (priceValue === null || priceValue < 0) {
      setFieldErrors({ selling_price: sr.create.invalidNumber });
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

    const parsed = recipeInsertSchema.safeParse({
      venue_id: venueId,
      name,
      description: description.trim() ? description.trim() : null,
      portions: portionsValue,
      selling_price: priceValue,
    });

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key]) {
          errors[key] =
            key === "name" ? sr.auth.errors.required : issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const result = await createRecipeAction({
        venue_id: parsed.data.venue_id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        portions: parsed.data.portions,
        selling_price: parsed.data.selling_price,
      });

      if ("error" in result) {
        const limitCode = getFreeLimitCode(result.error);
        if (limitCode || result.error.code === "LIMIT_REACHED") {
          showFreeLimit(limitCode ?? "FREE_LIMIT_RECIPES");
          return;
        }
        if (handleError(result.error)) return;
        if (
          result.error.code === "VALIDATION_ERROR" &&
          result.error.message === "duplicate"
        ) {
          setFormError(sr.create.duplicateName);
          return;
        }
        setFormError(sr.create.genericError);
        return;
      }

      const data = result.data;
      const created: CreatedRecipeSummary = {
        id: data.id,
        venue_id: data.venue_id,
        name: data.name,
        description: data.description,
        portions: Number(data.portions) || 1,
        selling_price: Number(data.selling_price) || 0,
      };

      const cached: Omit<CachedRecipe, "cachedAt"> = {
        ...created,
      };
      void saveRecentRecipes([cached]);

      onCreated?.(created);
      reset();
      onClose();
      router.push(`/recipes/${created.id}`);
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
      title={sr.create.recipe.title}
      size="md"
      footer={
        <div className="grid gap-3">
          {formError ? (
            <p role="alert" className="text-ui-sm text-danger">
              {formError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <PrimaryButton type="button" variant="secondary" onClick={handleClose} disabled={loading}>
              {sr.common.cancel}
            </PrimaryButton>
            <PrimaryButton type="submit" form={formId} loading={loading}>
              {sr.create.recipe.submit}
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <form id={formId} className="grid gap-6" onSubmit={onSubmit} noValidate>
        <RecipeFormFields
          namePrefix="recipe"
          name={name}
          description={description}
          portions={portions}
          sellingPrice={sellingPrice}
          onName={setName}
          onDescription={setDescription}
          onPortions={setPortions}
          onSellingPrice={setSellingPrice}
          errors={fieldErrors}
        />
      </form>
    </BottomSheet>
  );
}
