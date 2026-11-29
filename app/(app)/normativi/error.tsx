"use client";

import RouteError from "@/components/ui/RouteError";
import { normativiSr } from "@/lib/i18n/normativi";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <RouteError
      title={normativiSr.title}
      description={normativiSr.subtitle}
      message="Stranica nije učitana."
      reset={reset}
    />
  );
}
