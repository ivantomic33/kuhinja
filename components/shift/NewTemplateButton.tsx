"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { CreateTemplateSheet } from "@/components/create/CreateTemplateSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { shiftPageSr as S } from "@/lib/i18n/people-pages";

/** "Novi šablon" (šef): opens the existing template sheet, then the new template. */
export function NewTemplateButton({
  venueId,
  currentCount,
  variant = "primary",
}: {
  venueId: string | null;
  currentCount: number;
  variant?: "primary" | "secondary" | "outline";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PrimaryButton variant={variant} leftIcon={<Plus aria-hidden="true" />} onClick={() => setOpen(true)}>
        {S.newTemplate}
      </PrimaryButton>
      <AnimatePresence>
        {open ? (
          <CreateTemplateSheet
            open
            onClose={() => setOpen(false)}
            venueId={venueId}
            currentCount={currentCount}
            onCreated={(template) => {
              setOpen(false);
              router.push(`/shift/${template.id}`);
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
