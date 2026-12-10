import { loadNormativiBundle, venueInWorkspace } from "@/lib/normativi/read";
import { normativiDataQuerySchema } from "@/lib/normativi/schemas";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleGET(request: Request) {
  const auth = await requireExportUser();
  if ("error" in auth) {
    return Response.json(auth, { status: actionHttpStatus(auth.error) });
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
      status: actionHttpStatus(member.error),
    });
  }

  const [{ data: hasFeature, error: featureError }, venueOk] = await Promise.all([
    member.supabase.rpc("workspace_has_feature", {
      p_workspace_id: member.workspaceId,
      p_feature: "accounting_norms",
    }),
    venueInWorkspace(member.supabase, parsed.data.venueId, member.workspaceId),
  ]);
  if (featureError) throw new Error("Workspace entitlement lookup failed", { cause: featureError });
  if (!hasFeature) {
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

  if (!venueOk) {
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

export const GET = withApiErrors(handleGET);
