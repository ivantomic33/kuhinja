import Link from "next/link";
import { notFound } from "next/navigation";
import { Inbox, Wallet } from "lucide-react";
import { PoPage } from "@/components/purchase-orders/PoHero";
import { KpiCard } from "@/components/ui/KpiCard";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { PurchaseOrderDetailClient } from "@/components/purchase-orders/PurchaseOrderDetailClient";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { hasWorkspaceFeature } from "@/lib/billing/entitlements-server";
import { requirePageRole } from "@/lib/workspace/server";
import { asPoStatus, poAmount } from "@/lib/purchase-orders/list-view";
import { formatDin } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const day = new Intl.DateTimeFormat("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Belgrade" });
const fmtDay = (iso: string) => day.format(new Date(iso)).replaceAll(" ", "");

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
  const dateLine = status === "primljeno" && order.received_at ? P.received.replace("{date}", fmtDay(String(order.received_at)))
    : status === "poslato" && order.sent_at ? P.sent.replace("{date}", fmtDay(String(order.sent_at)))
    : P.created.replace("{date}", fmtDay(String(order.created_at)));

  return (
    <PoPage
      id="po-detail-title"
      title={`#${order.number} ${supplierName}`}
      pill={chip.label}
      lead={dateLine.charAt(0).toUpperCase() + dateLine.slice(1)}
      before={(
        <p className="text-sm">
          <Link href="/purchase-orders" className="text-accent hover:underline">{P.back}</Link>
        </p>
      )}
    >
      <div className={cn("grid grid-cols-2 sm:max-w-xl", fx.kpis)}>
        <KpiCard label={P.colItems} icon={<Inbox />} value={items.length} />
        <KpiCard label={P.colAmount} icon={<Wallet />} value={formatDin(amount)} suffix="din" />
      </div>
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
    </PoPage>
  );
}
