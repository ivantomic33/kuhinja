import { loadStripeSubscriptions } from "@/lib/billing/stripe-actions";
import { formatShortDate } from "@/lib/utils/format";
import { BentoCard } from "@/components/ui/BentoCard";

const statuses = {
  active: "Aktivna",
  trialing: "Probni period",
  past_due: "Plaćanje kasni",
  canceled: "Otkazana",
  unpaid: "Neplaćena",
  incomplete: "Nedovršena",
  incomplete_expired: "Istekla",
  paused: "Pauzirana",
};

export async function StripeSubscriptionStatus() {
  const result = await loadStripeSubscriptions();
  if ("error" in result) {
    return <p role="alert" className="text-sm text-danger">Status Stripe pretplate nije učitan.</p>;
  }
  if (result.data.length === 0) return null;

  return (
    <BentoCard header={<h2 className="text-base font-semibold">Stripe pretplate</h2>}>
      <ul className="grid gap-2">
        {result.data.map((row) => (
          <li key={row.id} className="flex flex-wrap gap-x-3">
            <span className="font-medium">{statuses[row.status]}</span>
            {row.current_period_end ? (
              <span className="text-sm text-muted">
                {row.cancel_at_period_end ? "Ističe" : "Trenutni period do"} {formatShortDate(row.current_period_end)}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </BentoCard>
  );
}
