"use client";

import type { ComponentProps } from "react";
import { Questionnaire as Primitive } from "@shadcn/react/questionnaire";
import { cn } from "@/lib/utils/cn";

function Choice({ children, className, ...props }: ComponentProps<typeof Primitive.Choice>) {
  return (
    <Primitive.Choice
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-text transition-colors",
        "hover:border-border-strong data-checked:border-accent data-checked:bg-accent/10 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Primitive.ChoiceInput className="focus-ring size-4 shrink-0 accent-accent" />
      <Primitive.ChoiceLabel>{children}</Primitive.ChoiceLabel>
    </Primitive.Choice>
  );
}

export const Questionnaire = { ...Primitive, Choice };
