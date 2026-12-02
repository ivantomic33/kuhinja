import "server-only";
import { clientIp } from "@/lib/security/client-ip";

type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message: string } | null }>;
};

/**
 * Records the just-created session in public.login_events (admin sign-in
 * history, daily activity, new-IP alerts). The RPC only accepts the caller's
 * own session within 10 minutes of creation and dedupes with the auth.sessions
 * trigger. Never throws: a failed log must not block a sign-in.
 */
export async function recordLoginEvent(supabase: unknown, headers: Headers): Promise<void> {
  try {
    const { error } = await (supabase as RpcClient).rpc("login_event_record", {
      p_ip: clientIp(headers),
      p_user_agent: headers.get("user-agent")?.slice(0, 400) ?? null,
    });
    // PGRST202 = function not deployed yet (migration not applied): stay quiet.
    if (error && error.code !== "PGRST202") console.warn("[auth:login-event]", error.code, error.message);
  } catch {
    // ignore
  }
}
