import { normativiExportQuerySchema } from "@/lib/normativi/schemas";
import { buildNormRecipe } from "@/lib/normativi/calc";
import {
  loadNormativiRecipes,
  loadNormativiSales,
} from "@/lib/normativi/read";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseRecipeIds(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseIncludeSales(raw: string | null): unknown {
  if (raw == null || raw === "") return true;
  if (["1", "true", "yes"].includes(raw)) return true;
  if (["0", "false", "no"].includes(raw)) return false;
  return raw;
}

async function handleGET(request: Request) {
  const auth = await requireExportUser();
  if ("error" in auth) {
    return Response.json(auth, { status: actionHttpStatus(auth.error) });
  }

  const url = new URL(request.url);
  const parsed = normativiExportQuerySchema.safeParse({
    format: url.searchParams.get("format") ?? "pdf",
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    venueId: url.searchParams.get("venueId"),
    recipeIds: parseRecipeIds(url.searchParams.get("recipeIds")),
    includeSales: parseIncludeSales(url.searchParams.get("includeSales")),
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

  const [{ data: hasFeature, error: featureError }, { data: venue, error: venueError }] = await Promise.all([
    member.supabase.rpc("workspace_has_feature", {
      p_workspace_id: member.workspaceId,
      p_feature: "accounting_norms",
    }),
    member.supabase.from("venues")
      .select("id, name").eq("id", parsed.data.venueId).eq("workspace_id", member.workspaceId).maybeSingle(),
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

  if (venueError) throw new Error("Venue lookup failed", { cause: venueError });
  if (!venue) {
    return Response.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "Lokal nije pronađen.",
        },
      },
      { status: 404 },
    );
  }

  const recipeIdSet = new Set(parsed.data.recipeIds);
  const [allRecipes, sales] = await Promise.all([
    loadNormativiRecipes(member.supabase, parsed.data.venueId, [...recipeIdSet]),
    parsed.data.includeSales
      ? loadNormativiSales(
          member.supabase,
          parsed.data.venueId,
          parsed.data.from,
          parsed.data.to,
        )
      : Promise.resolve({} as Record<string, number>),
  ]);

  const selected = allRecipes.filter((r) => recipeIdSet.has(r.id));
  if (selected.length === 0) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Izaberi bar jedno jelo.",
        },
      },
      { status: 400 },
    );
  }

  const norms = selected.map((recipe) =>
    buildNormRecipe(
      recipe,
      sales[recipe.id] ?? 0,
      parsed.data.includeSales,
    ),
  );

  const filenameBase = `normativi-${parsed.data.from}-${parsed.data.to}`;

  if (parsed.data.format === "pdf") {
    const { buildNormativiPdf } = await import("@/lib/normativi/export-pdf");
    const bytes = await buildNormativiPdf({
      venueName: venue.name,
      from: parsed.data.from,
      to: parsed.data.to,
      includeSales: parsed.data.includeSales,
      generatedAt: new Date(),
      recipes: norms,
    });
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filenameBase}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const { buildNormativiXlsx } = await import("@/lib/normativi/export-xlsx");
  const bytes = await buildNormativiXlsx({
    venueName: venue.name,
    from: parsed.data.from,
    to: parsed.data.to,
    includeSales: parsed.data.includeSales,
    recipes: norms,
  });

  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filenameBase}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}

export const GET = withApiErrors(handleGET);
