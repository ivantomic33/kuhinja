import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { PurchaseOrdersClient } from "@/components/purchase-orders/PurchaseOrdersClient";
import { PoPage } from "@/components/purchase-orders/PoHero";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { getEntitlements, minPlanFor } from "@/lib/plan/entitlements";
import { asPoStatus, parseStatusFilter, poAmount, poKpis, type PoLite } from "@/lib/purchase-orders/list-view";
import { createClient } from "@/lib/supabase/server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { belgradeMonthBounds } from "@/lib/waste/period";
import { requirePageRole } from "@/lib/workspace/server";

type Props = { searchParams: Promise<{ status?: string; q?: string }> };

/** Narudžbenice (§9.8): Pro+ list with 3 KPIs (D15), status chips and search. */
export default async function PurchaseOrdersPage({ searchParams }: Props) {
  const [active, supabase, sp] = await Promise.all([requirePageRole("chef"), createClient(), searchParams]);
  const workspaceId = active?.workspaceId ?? null;
  const plan = workspaceId ? await readWorkspacePlan(supabase, workspaceId) : "free";

  if (!getEntitlements(plan).purchaseOrders) {
    return (
      <PoPage title={P.title} lead={`${P.lead1} · ${P.lead2}`}>
        <LockPanel
          title={P.lockTitle}
          text={P.lockText}
          bullets={[...P.lockBullets]}
          unlockPlan={minPlanFor("purchaseOrders") ?? "pro"}
          preview={<LockGhostTable columns={[P.colOrder, P.colItems, P.colAmount, P.colStatus]} />}
        />
      </PoPage>
    );
  }

  let orders: PoLite[] = [];
  const prices = new Map<string, number>();
  const ingredientInfo = new Map<string, { name: string; unit: string }>();
  let loadError = false;
  if (workspaceId) {
    const [ordersRes, pricesRes] = await Promise.all([
      supabase
        .from("purchase_orders")
        .select("id, number, status, created_at, sent_at, received_at, suppliers ( name ), purchase_order_items ( ingredient_id, qty_ordered, qty_received, unit_price_received )")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("ingredients").select("id, name, unit, price").eq("workspace_id" as "id", workspaceId).limit(2000),
    ]);
    loadError = Boolean(ordersRes.error);
    for (const row of (pricesRes.data ?? []) as Array<{ id: string; name?: unknown; unit?: unknown; price: unknown }>) {
      prices.set(String(row.id), Number(row.price) || 0);
      ingredientInfo.set(String(row.id), { name: String(row.name ?? ""), unit: String(row.unit ?? "") });
    }
    orders = ((ordersRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const supplierRaw = row.suppliers as { name?: string } | Array<{ name?: string }> | null;
      const supplier = Array.isArray(supplierRaw) ? supplierRaw[0] : supplierRaw;
      const items = (row.purchase_order_items ?? []) as Array<Record<string, unknown>>;
      return {
        id: String(row.id),
        number: Number(row.number) || 0,
        status: asPoStatus(row.status),
        createdAt: String(row.created_at),
        sentAt: (row.sent_at as string | null) ?? null,
        receivedAt: (row.received_at as string | null) ?? null,
        supplierName: supplier?.name ?? null,
        items: items.map((item) => ({
          ingredientId: (item.ingredient_id as string | null) ?? null,
          qtyOrdered: Number(item.qty_ordered) || 0,
          qtyReceived: item.qty_received == null ? null : Number(item.qty_received),
          unitPriceReceived: item.unit_price_received == null ? null : Number(item.unit_price_received),
        })),
      };
    });
  }

  const month = belgradeMonthBounds();
  const kpis = poKpis(orders, prices, month);
  return (
    <PurchaseOrdersClient
      workspaceId={workspaceId}
      rows={orders.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        createdAt: order.createdAt,
        sentAt: order.sentAt,
        receivedAt: order.receivedAt,
        supplierName: order.supplierName,
        itemCount: order.items.length,
        amount: poAmount(order, prices),
        lines: order.items.map((item) => {
          const info = item.ingredientId ? ingredientInfo.get(item.ingredientId) : undefined;
          const received = order.status === "primljeno" && item.unitPriceReceived != null;
          const qty = received ? item.qtyReceived ?? item.qtyOrdered : item.qtyOrdered;
          const price = received ? item.unitPriceReceived ?? 0 : item.ingredientId ? prices.get(item.ingredientId) ?? 0 : 0;
          return { name: info?.name ?? "—", unit: info?.unit ?? "", qty, price, amount: Math.round(qty * price) };
        }),
      }))}
      kpis={kpis}
      month={month.from}
      initialStatus={parseStatusFilter(sp.status)}
      initialQuery={typeof sp.q === "string" ? sp.q.slice(0, 80) : ""}
      loadError={loadError}
    />
  );
}
