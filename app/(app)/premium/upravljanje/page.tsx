import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ManageSubscription } from "@/components/billing/ManageSubscription";
import { PageHeader } from "@/components/ui/PageHeader";
import { StateLink } from "@/components/ui/RouteStates";
import { getBillingCatalog } from "@/lib/billing/catalog";
import { requireManageableSubscription } from "@/lib/billing/guard";
import * as sr from "@/lib/i18n/sr";
import { requirePageRole } from "@/lib/workspace/server";

const copy = sr.billing.management;

export const metadata = { title: copy.title, robots: { index: false, follow: false } };

export default async function ManagePremiumPage() {
  await requirePageRole("chef");
  const access = await requireManageableSubscription();
  if ("error" in access) {
    if (access.error.code === "UNAUTHORIZED") redirect("/login?next=%2Fpremium%2Fupravljanje");
    if (access.error.code === "UPGRADE_REQUIRED") redirect("/settings/paket");
    throw new Error(access.error.message);
  }

  const subscription = access.subscription;
  const catalog = await getBillingCatalog();
  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title={copy.title}
        description={copy.description}
        action={
          <StateLink href="/settings/paket" variant="ghost">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            {copy.backToBilling}
          </StateLink>
        }
      />
      <ManageSubscription
        catalog={catalog}
        plan={subscription.plan_key}
        periodEnd={subscription.current_period_end}
        trialing={subscription.status === "trialing"}
        cancelAtPeriodEnd={subscription.cancel_at_period_end}
      />
    </div>
  );
}
