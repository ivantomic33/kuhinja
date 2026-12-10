import { allergenExportQuerySchema } from "@/lib/allergens/schemas";
import type { AllergenCode, AllergenPresence } from "@/lib/allergens/catalog";
import { ALLERGEN_CODES } from "@/lib/allergens/catalog";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseRecipesParam(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

async function handleGET(request: Request) {
  const auth = await requireExportUser();
  if ("error" in auth) {
    return Response.json(auth, { status: actionHttpStatus(auth.error) });
  }

  const url = new URL(request.url);
  const parsed = allergenExportQuerySchema.safeParse({
    recipes: parseRecipesParam(url.searchParams.get("recipes")),
    format: url.searchParams.get("format") ?? "pdf",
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

  const recipeIds = [...new Set(parsed.data.recipes)];

  const { data: recipes, error: recipesError } = await auth.supabase
    .from("recipes")
    .select("id, name, workspace_id")
    .in("id", recipeIds);

  if (recipesError) {
    console.error("[allergens-export]", recipesError.code, recipesError.message);
    return Response.json(
      { error: { code: "INTERNAL_ERROR", message: "Internal error." } },
      { status: 500 },
    );
  }

  if (!recipes || recipes.length !== recipeIds.length) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Recepti nisu pronađeni." } },
      { status: 404 },
    );
  }

  const workspaceIds = [
    ...new Set(recipes.map((row) => row.workspace_id as string).filter(Boolean)),
  ];

  const access = await auth.supabase.rpc("workspace_feature_access", {
    p_workspace_ids: workspaceIds,
    p_feature: "allergens",
  });
  if (access.error || !Array.isArray(access.data)) {
    throw new Error("Allergen export authorization unavailable");
  }
  const permissions = access.data as Array<{ workspace_id: string; member_ok: boolean; has_feature: boolean }>;
  if (permissions.length !== workspaceIds.length || permissions.some((row) => row.member_ok !== true)) {
    return Response.json({ error: { code: "FORBIDDEN", message: "Nemaš pristup ovom radnom prostoru." } }, { status: 403 });
  }
  if (permissions.some((row) => row.has_feature !== true)) {
    return Response.json({ error: { code: "UPGRADE_REQUIRED", message: "Za izvoz alergena potreban je Pro paket vlasnika radnog prostora." } }, { status: 402 });
  }

  const matrixPage = (offset: number) => auth.supabase
    .from("recipe_allergens")
    .select("recipe_id, allergen_code, presence")
    .in("recipe_id", recipeIds)
    .order("recipe_id", { ascending: true })
    .order("allergen_code", { ascending: true })
    .range(offset, offset + 999);
  const [matrix, { data: workspace, error: workspaceError }] = await Promise.all([
    matrixPage(0),
    auth.supabase.from("workspaces").select("name").eq("id", recipes[0].workspace_id).maybeSingle(),
  ]);

  if (matrix.error) {
    console.error("[allergens-export]", matrix.error.code, matrix.error.message);
    return Response.json(
      { error: { code: "INTERNAL_ERROR", message: "Internal error." } },
      { status: 500 },
    );
  }

  const matrixRows = [...(matrix.data ?? [])];
  let pageSize = matrixRows.length;
  while (pageSize === 1000) {
    const next = await matrixPage(matrixRows.length);
    if (next.error) throw new Error("Allergen matrix page unavailable");
    pageSize = next.data?.length ?? 0;
    matrixRows.push(...(next.data ?? []));
  }

  const totalsByRecipe = new Map<
    string,
    Partial<Record<AllergenCode, AllergenPresence>>
  >();

  for (const row of matrixRows ?? []) {
    const code = row.allergen_code as string;
    const presence = row.presence as string;
    if (!(ALLERGEN_CODES as readonly string[]).includes(code)) continue;
    if (presence !== "contains" && presence !== "trace") continue;
    const map = totalsByRecipe.get(row.recipe_id as string) ?? {};
    map[code as AllergenCode] = presence as AllergenPresence;
    totalsByRecipe.set(row.recipe_id as string, map);
  }

  if (workspaceError) throw new Error("Workspace lookup failed", { cause: workspaceError });

  const { buildAllergenPdf } = await import("@/lib/allergens/pdf");

  const pdfBytes = await buildAllergenPdf({
    workspaceName: workspace?.name ?? "Foodrino",
    generatedAt: new Date(),
    recipes: recipes.map((recipe) => ({
      id: recipe.id as string,
      name: recipe.name as string,
      totals: totalsByRecipe.get(recipe.id as string) ?? {},
    })),
  });

  const filename = `alergeni-${new Date().toISOString().slice(0, 10)}.pdf`;
  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}


export const GET = withApiErrors(handleGET);
