"use client";

import RouteError from "@/components/ui/RouteError";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <RouteError
      title="Stolovi"
      description="Raspored stolova u tvom lokalu"
      message="Stranica nije učitana."
      reset={reset}
    />
  );
}
