import "server-only";
import { cache } from "react";
import type { createClient } from "@/lib/supabase/server";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

export type AppBanner = {
  id: string;
  body: string;
  kind: "info" | "novo" | "upozorenje";
  link: string | null;
  ends_at: string;
};

export type RequestGate = {
  maintenance: boolean;
  loginEnabled: boolean;
  isAdmin: boolean;
  suspended: boolean;
  banners: AppBanner[];
  /** False when the gate RPC is not deployed yet (migration pending) or failed. */
  available: boolean;
  /** True when the RPC exists but errored: suspension state is unknown. */
  failed: boolean;
};

const OPEN_GATE: RequestGate = {
  maintenance: false,
  loginEnabled: true,
  isAdmin: false,
  suspended: false,
  banners: [],
  available: false,
  failed: false,
};

const FAILED_GATE: RequestGate = { ...OPEN_GATE, failed: true };

function isSafeInternalLink(link: unknown): link is string {
  return typeof link === "string" && /^\/[A-Za-z0-9/_.~%?=&-]*$/.test(link) && !link.startsWith("//");
}

/**
 * Per-request kitchen gate (maintenance, suspension, banners for the plan).
 * One cheap definer RPC; never reads admin tables directly.
 * A missing RPC (migration pending) gives an open gate. An RPC error gives a
 * `failed` gate: pages still render (the Auth hook and bans stay primary),
 * but gateBlocks() refuses server actions until the state is known again.
 */
export const getRequestGate = cache(async (supabase: ServerSupabase, plan: string | null = null): Promise<RequestGate> => {
  try {
    const { data, error } = await supabase.rpc("app_request_gate", { p_plan: plan });
    if (error || !data || typeof data !== "object") {
      if (error?.code === "PGRST202" || error?.code === "42883") return OPEN_GATE;
      console.error("[admin:gate]", error?.code ?? "no-data", error?.message ?? "");
      return FAILED_GATE;
    }
    const raw = data as Record<string, unknown>;
    const banners = Array.isArray(raw.banners) ? (raw.banners as AppBanner[]) : [];
    return {
      maintenance: raw.maintenance === true,
      loginEnabled: raw.login_enabled !== false,
      isAdmin: raw.is_admin === true,
      suspended: raw.suspended === true,
      banners: banners
        .filter((b) => b && typeof b.body === "string")
        .map((b) => ({ ...b, link: isSafeInternalLink(b.link) ? b.link : null })),
      available: true,
      failed: false,
    };
  } catch (error) {
    console.error("[admin:gate]", error instanceof Error ? error.message : "unknown");
    return FAILED_GATE;
  }
});

/**
 * Non-admins are blocked during maintenance; suspended accounts always.
 * "unavailable" (gate RPC errored) blocks mutations only: callers that render
 * pages must not redirect on it, or /odrzavanje would bounce straight back.
 */
export function gateBlocks(gate: RequestGate): "maintenance" | "suspended" | "unavailable" | null {
  if (gate.suspended) return "suspended";
  if (gate.failed) return "unavailable";
  if (gate.maintenance && !gate.isAdmin) return "maintenance";
  return null;
}
