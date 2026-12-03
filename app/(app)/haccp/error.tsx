"use client";

import RouteError from "@/components/ui/RouteError";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <RouteError
      title="Bezbednost hrane"
      description="Temperature i čišćenje"
      message="Stranica nije učitana."
      reset={reset}
    />
  );
}
