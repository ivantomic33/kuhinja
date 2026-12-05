import "server-only";
import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/server";
import { DEFAULT_PUBLIC_SETTINGS, parsePublicSettings, type AppPublicSettings } from "@/lib/admin/public-settings";

export { DEFAULT_PUBLIC_SETTINGS, parsePublicSettings, type AppPublicSettings };

/**
 * Global switches for login/register/maintenance, read through the anon-safe
 * definer RPC. It never writes for anon callers: expired switches are applied
 * in the returned values only (security audit #23). Cached per request.
 */
export const getPublicSettings = cache(async (): Promise<AppPublicSettings> => {
  try {
    const { data, error } = await createAnonClient().rpc("app_public_settings");
    if (error) {
      if (error.code !== "PGRST202") console.error("[admin:settings]", error.code, error.message);
      return DEFAULT_PUBLIC_SETTINGS;
    }
    return parsePublicSettings(data);
  } catch {
    return DEFAULT_PUBLIC_SETTINGS;
  }
});

/**
 * Middleware-only read of the maintenance switch. Middleware runs on every
 * GET navigation and React `cache()` does not dedupe there, so without this
 * each page view paid a Supabase round trip. The result is kept per server
 * instance for MAINTENANCE_CACHE_TTL_MS: turning maintenance on or off takes
 * effect within that window. Concurrent misses share one in-flight request.
 * Pages and actions that gate login/signup keep using getPublicSettings().
 */
export const MAINTENANCE_CACHE_TTL_MS = 15_000;
let maintenanceCache: { value: boolean; expiresAt: number } | null = null;
let maintenanceInFlight: Promise<boolean> | null = null;

export async function isMaintenanceEnabledCached(now = Date.now()): Promise<boolean> {
  if (maintenanceCache && maintenanceCache.expiresAt > now) return maintenanceCache.value;
  maintenanceInFlight ??= getPublicSettings()
    .then(({ maintenance }) => {
      maintenanceCache = { value: maintenance.enabled, expiresAt: Date.now() + MAINTENANCE_CACHE_TTL_MS };
      return maintenance.enabled;
    })
    .finally(() => {
      maintenanceInFlight = null;
    });
  return maintenanceInFlight;
}
