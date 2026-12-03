import { loadNormativiBundle, venueInWorkspace } from "@/lib/normativi/read";
import { normativiDataQuerySchema } from "@/lib/normativi/schemas";
import { requireActionUser } from "@/lib/server/action";
import { getEntitlements } from "@/lib/plan/entitlements";
import { readUserPlan } from "@/lib/supabase/plan-server";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActionUser();
  if ("error" in auth) {
    return Response.json(auth, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = normativiDataQuerySchema.safeParse({
    venueId: url.searchParams.get("venueId"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    workspaceId: url.searchParams.get("workspaceId") ?? undefined,
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: first?.message ?? "Invalid query.",
        },
      },
      { status: 400 },
    );
  }

  // Same minimum role as the /normativi page: costs and sales are chef data.
  const member = await requireWorkspaceMember(
    "chef",
    parsed.data.workspaceId,
    auth,
  );
  if ("error" in member) {
    return Response.json(member, {
      status: member.error.code === "UNAUTHORIZED" ? 401 : 403,
    });
  }

  const { data: hasFeature } = await member.supabase.rpc(
    "workspace_has_feature",
    {
      p_workspace_id: member.workspaceId,
      p_feature: "accounting_norms",
    },
  );
  // Billing plan too, so the API matches the locked page and sidebar.
  const { plan } = await readUserPlan(member.supabase, member.user.id);
  if (!hasFeature || !getEntitlements(plan).accountingNorms) {
    return Response.json(
      {
        error: {
          code: "UPGRADE_REQUIRED",
          message: "Normativi zahtevaju Pro paket.",
        },
      },
      { status: 402 },
    );
  }

  if (!(await venueInWorkspace(member.supabase, parsed.data.venueId, member.workspaceId))) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Lokal nije pronađen." } },
      { status: 404 },
    );
  }

  const bundle = await loadNormativiBundle(
    member.supabase,
    parsed.data.venueId,
    parsed.data.from,
    parsed.data.to,
  );

  return Response.json(bundle, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
