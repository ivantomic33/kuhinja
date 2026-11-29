"use client";

import RouteError from "@/components/ui/RouteError";
import { posImportSr } from "@/lib/i18n/pos-import";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <RouteError
      title={posImportSr.title}
      description={posImportSr.subtitle}
      message="Stranica nije učitana."
      reset={reset}
    />
  );
}
