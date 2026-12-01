import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/Chip";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { PurchaseOrderDetailClient } from "@/components/purchase-orders/PurchaseOrderDetailClient";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { hasWorkspaceFeature } from "@/lib/billing/entitlements-server";
import { requirePageRole } from "@/lib/workspace/server";
import { asPoStatus, poAmount } from "@/lib/purchase-orders/list-view";
import { formatDin } from "@/lib/utils/format";

function emailProviderConfigured() {
  return Boolean(
    process.env.RESEND_API_KEY ||
      process.env.SMTP_URL ||
      process.env.EMAIL_PROVIDER_URL,
  );
}

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageRole("chef");
  const { id } = await params;
  const supabase = await createClient();
  const user = await getServerUser();

  if (!user) notFound();

  const { data: order } = await supabase
    .from("purchase_orders")
    .select(
      "id, number, status, workspace_id, created_at, sent_at, received_at, suppliers ( name, contact_email ), purchase_order_items ( id, ingredient_id, ingredient_name_snapshot, unit, qty_ordered, qty_received, unit_price_received )",
    )
    .eq("id", id)
    .maybeSingle();

  if (!order) notFound();
  if (!await hasWorkspaceFeature(supabase, order.workspace_id, "purchaseOrders")) notFound();

  const supplier = Array.isArray(order.suppliers)
    ? order.suppliers[0]
    : order.suppliers;
  const items = (order.purchase_order_items ?? []) as Array<{
    id: string;
    ingredient_id: string | null;
    ingredient_name_snapshot: string;
    unit: string;
    qty_ordered: number;
    qty_received: number | null;
    unit_price_received: number | null;
  }>;

  const ingredientIds = items.map((item) => item.ingredient_id).filter((id): id is string => Boolean(id));
  const { data: priceRows } = ingredientIds.length
    ? await supabase.from("ingredients").select("id, price").in("id", ingredientIds)
    : { data: [] as Array<{ id: string; price: number }> };
  const prices = new Map((priceRows ?? []).map((row) => [String(row.id), Number(row.price) || 0]));
  const status = asPoStatus(order.status);
  const amount = poAmount({
    id: String(order.id), number: Number(order.number) || 0, status,
    createdAt: String(order.created_at), sentAt: null, receivedAt: null, supplierName: null,
    items: items.map((item) => ({
      ingredientId: item.ingredient_id,
      qtyOrdered: Number(item.qty_ordered) || 0,
      qtyReceived: item.qty_received == null ? null : Number(item.qty_received),
      unitPriceReceived: item.unit_price_received == null ? null : Number(item.unit_price_received),
    })),
  }, prices);
  const supplierName = (supplier as { name?: string } | null)?.name ?? P.noSupplier;
  const chip = status === "primljeno" ? { tone: "ok" as const, label: P.statusReceived }
    : status === "poslato" ? { tone: "warn" as const, label: P.statusSent }
    : { tone: "neutral" as const, label: P.statusDraft };

  return (
    <div className="grid gap-5">
      <p className="text-sm">
        <Link href="/purchase-orders" className="text-accent hover:underline">{P.back}</Link>
      </p>
      <PageHeader
        title={`#${order.number} ${supplierName}`}
        titleAddon={<StatusChip tone={chip.tone}>{chip.label}</StatusChip>}
      />
      <dl className="tp-card grid grid-cols-2 gap-3 p-4 sm:max-w-md">
        <div><dt className="text-xs text-text-muted">{P.colItems}</dt><dd className="text-lg font-semibold tabular-nums">{items.length}</dd></div>
        <div><dt className="text-xs text-text-muted">{P.colAmount}</dt><dd className="text-lg font-semibold tabular-nums">{formatDin(amount)} din</dd></div>
      </dl>
      <PurchaseOrderDetailClient
        orderId={order.id as string}
        status={order.status as string}
        number={Number(order.number) || 0}
        supplierName={(supplier as { name?: string } | null)?.name ?? null}
        supplierEmail={
          (supplier as { contact_email?: string | null } | null)?.contact_email ??
          null
        }
        items={items.map((item) => ({
          id: item.id,
          ingredient_name_snapshot: item.ingredient_name_snapshot,
          unit: item.unit,
          qty_ordered: Number(item.qty_ordered) || 0,
          qty_received:
            item.qty_received == null ? null : Number(item.qty_received),
          unit_price_received:
            item.unit_price_received == null
              ? null
              : Number(item.unit_price_received),
        }))}
        emailEnabled={emailProviderConfigured()}
      />
    </div>
  );
}
