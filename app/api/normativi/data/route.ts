import { z } from "zod";
import { loadNormativiBundle } from "@/lib/normativi/read";
import { requireActionUser } from "@/lib/server/action";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z
  .object({
    venueId: z.string().uuid(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    workspaceId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.from > value.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Početni datum mora biti pre završnog.",
        path: ["from"],
      });
    }
  });

export async function GET(request: Request) {
  const auth = await requireActionUser();
  if ("error" in auth) {
    return Response.json(auth, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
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

  const member = await requireWorkspaceMember(
    "cook",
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
