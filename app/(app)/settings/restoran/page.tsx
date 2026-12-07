import { Building2, MessageSquare, Store, Target } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { VenueFoodCostTargetForm } from "@/components/settings/VenueFoodCostTargetForm";
import { VenueNameForm } from "@/components/settings/VenueNameForm";
import { PoMessageTemplateForm } from "@/components/settings/PoMessageTemplateForm";
import { hasMinRole } from "@/lib/auth/permissions";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { getEntitlements, isUnlimited } from "@/lib/plan/entitlements";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { createClient } from "@/lib/supabase/server";
import { getSettingsVenues, multiVenuePlan } from "@/lib/settings/venue-server";
import { requirePageRole } from "@/lib/workspace/server";

const R = S.restoran;

function formatPct(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

/** Podešavanja · Restoran (§9.12): Lokal (rename manager+, D14), Ciljni trošak namirnica, Lokali (Business). */
export default async function SettingsRestoranPage() {
  const active = await requirePageRole("chef");
  const [venues, details] = await Promise.all([getSettingsVenues(), getPlanDetails()]);
  const manager = active ? hasMinRole(active.role, "manager") : false;
  const venue = venues[0] ?? null;
  const multiVenue = isUnlimited(getEntitlements(details.plan).maxLocations);

  let memberCount: number | null = null;
  if (multiVenue && active) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("workspace_members")
      .select("user_id", { count: "exact", head: true })
      .eq("workspace_id", active.workspaceId);
    memberCount = count ?? null;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="tp-card st-card">
        <div className="st-card-head is-lead">
          <h2 className="st-card-title"><span className="tb-ic" aria-hidden="true"><Store /></span>{R.venueTitle}</h2>
          <p className="st-card-lead">{R.venueText}</p>
        </div>
        {venue ? (
          <VenueNameForm venueId={venue.id} initialName={venue.name} canEdit={manager} />
        ) : (
          <p className="text-ui-sm text-text-2">{R.noVenue}</p>
        )}
      </section>

      <section className="tp-card st-card">
        <div className="st-card-head is-lead">
          <h2 className="st-card-title"><span className="tb-ic" aria-hidden="true"><Target /></span>{R.targetTitle}</h2>
          <p className="st-card-lead">{R.targetText}</p>
        </div>
        {venue ? (
          <VenueFoodCostTargetForm
            venueId={venue.id}
            venueName={venue.name}
            initial={venue.target}
            hideVenue
            hint={R.targetHint(formatPct((venue.target.min + venue.target.max) / 2))}
            readOnly={!manager}
            readOnlyHint={R.targetReadOnly}
          />
        ) : (
          <p className="text-ui-sm text-text-2">{R.noVenue}</p>
        )}
      </section>

      <section className="tp-card st-card">
        <div className="st-card-head is-lead">
          <h2 className="st-card-title"><span className="tb-ic" aria-hidden="true"><MessageSquare /></span>{R.poTemplateTitle}</h2>
          <p className="st-card-lead">{R.poTemplateText}</p>
        </div>
        {venue ? (
          <PoMessageTemplateForm venueId={venue.id} venueName={venue.name} initialTemplate={venue.poTemplate} canEdit={manager} />
        ) : (
          <p className="text-ui-sm text-text-2">{R.noVenue}</p>
        )}
      </section>

      {multiVenue ? (
        <section className="tp-card st-card">
          <h2 className="st-card-title"><span className="tb-ic" aria-hidden="true"><Building2 /></span>{R.venuesTitle}</h2>
          <ul className="st-rows">
            {venues.map((row, index) => (
              <li key={row.id}>
                <div className="min-w-0">
                  <b className="truncate">{row.name}</b>
                  {memberCount !== null ? <small>{R.venueMembers(memberCount)}</small> : null}
                </div>
                {index === 0 ? <StatusChip tone="ok">{R.current}</StatusChip> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <UsageStrip label={R.multiTitle} title={R.multiTitle} text={R.multiText} unlockPlan={multiVenuePlan()} showMeter={false} />
      )}
    </div>
  );
}
