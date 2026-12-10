import { z } from "zod";
import { actionHttpStatus, requireExportUser, withApiErrors } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

async function handleGET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireExportUser();
  if ("error" in auth) {
    return Response.json(auth, { status: actionHttpStatus(auth.error) });
  }

  const { id: rawId } = await context.params;
  const idParsed = idSchema.safeParse(rawId);
  if (!idParsed.success) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "Neispravan ID." } },
      { status: 400 },
    );
  }

  const { data: order, error } = await auth.supabase
    .from("purchase_orders")
    .select(
      "id, number, status, created_at, workspace_id, suppliers ( name ), purchase_order_items ( ingredient_name_snapshot, qty_ordered, unit ), workspaces ( name )",
    )
    .eq("id", idParsed.data)
    .maybeSingle();

  if (error) {
    console.error("[purchase-order-pdf]", error.code, error.message);
    return Response.json(
      { error: { code: "INTERNAL_ERROR", message: "Internal error." } },
      { status: 500 },
    );
  }
  if (!order) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Narudžbina nije pronađena." } },
      { status: 404 },
    );
  }

  const [{ data: memberOk, error: memberError }, feature] = await Promise.all([
    auth.supabase.rpc("is_member", { p_workspace_id: order.workspace_id, p_min_role: "chef" }),
    auth.supabase.rpc("workspace_has_feature", { p_workspace_id: order.workspace_id, p_feature: "purchase_orders" }),
  ]);
  if (memberError || feature.error) throw new Error("Purchase order authorization unavailable");
  if (!memberOk) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Nemaš pristup." } },
      { status: 403 },
    );
  }

  if (!feature.data) return Response.json({ error: "UPGRADE_REQUIRED" }, { status: 402 });

  const supplier = Array.isArray(order.suppliers) ? order.suppliers[0] : order.suppliers;
  const workspace = Array.isArray(order.workspaces)
    ? order.workspaces[0]
    : order.workspaces;
  const items = (order.purchase_order_items ?? []) as Array<{
    ingredient_name_snapshot: string;
    qty_ordered: number;
    unit: string;
  }>;

  const { buildPurchaseOrderPdf } = await import("@/lib/purchase-orders/pdf");
  const pdfBytes = await buildPurchaseOrderPdf({
    workspaceName: (workspace as { name?: string } | null)?.name ?? "Foodrino",
    orderNumber: Number(order.number) || 0,
    status: order.status as string,
    supplierName: (supplier as { name?: string } | null)?.name ?? null,
    createdAt: new Date(order.created_at as string),
    lines: items.map((item) => ({
      name: item.ingredient_name_snapshot,
      qty: Number(item.qty_ordered) || 0,
      unit: item.unit,
    })),
  });

  const filename = `narudzbina-${order.number}.pdf`;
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
