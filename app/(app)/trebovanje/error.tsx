"use client";

import RouteError from "@/components/ui/RouteError";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

export default function Error({ reset }: { reset: () => void }) {
  return <RouteError title={t.title} message={t.loadError} reset={reset} />;
}
