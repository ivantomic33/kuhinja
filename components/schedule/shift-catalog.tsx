"use client";

import { createContext, useContext } from "react";
import { shifts, type ShiftCatalog } from "@/lib/schedule/math";

/**
 * Shift names + template times for the open location. ScheduleWorkspace
 * provides the location's catalog; outside it the built-in defaults apply.
 */
export const ShiftCatalogContext = createContext<ShiftCatalog>(shifts);

export function useShiftCatalog(): ShiftCatalog {
  return useContext(ShiftCatalogContext);
}
