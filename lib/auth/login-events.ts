import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/security/client-ip";

type ClaimsClient = {
  auth: { getClaims: () => Promise<{ data: { claims?: Record<string, unknown> } | null; error: unknown }> };
};

type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message: string } | null }>;
};

/**
 * Records the just-created session in public.login_events (admin sign-in
 * history, daily activity, new-IP alerts). The user and session come from the
 * verified JWT; the IP comes from this request, and the write goes through the
 * service_role-only login_event_record_for (the client cannot pick its IP). The
 * RPC only accepts a session of that user created within 10 minutes and dedupes
 * with the auth.sessions trigger. Never throws: a failed log must not block a sign-in.
 */
export async function recordLoginEvent(supabase: unknown, headers: Headers): Promise<void> {
  try {
    const { data } = await (supabase as ClaimsClient).auth.getClaims();
    const userId = data?.claims?.sub;
    const sessionId = data?.claims?.session_id;
    if (typeof userId !== "string" || typeof sessionId !== "string") return;

    const admin = createAdminClient() as unknown as RpcClient;
    const { error } = await admin.rpc("login_event_record_for", {
      p_user_id: userId,
      p_session_id: sessionId,
      p_ip: clientIp(headers),
      p_user_agent: headers.get("user-agent")?.slice(0, 400) ?? null,
    });
    // PGRST202 = function not deployed yet (migration not applied): stay quiet.
    if (error && error.code !== "PGRST202") console.warn("[auth:login-event]", error.code, error.message);
  } catch {
    // ignore
  }
}
