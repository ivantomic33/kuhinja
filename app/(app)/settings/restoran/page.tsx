import { StatusChip } from "@/components/ui/Chip";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { SettingsSection } from "@/components/settings/SettingsSection";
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

/** Podešavanja · Restoran: osnovni podaci (rename manager+), ciljni trošak namirnica, poruka dobavljaču, lokali. */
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

  const noVenue = <p className="stx-note">{R.noVenue}</p>;

  return (
    <>
      <SettingsSection id="st-basics" title={R.basicsTitle} description={R.venueText}>
        {venue ? <VenueNameForm venueId={venue.id} initialName={venue.name} canEdit={manager} /> : noVenue}
      </SettingsSection>

      <SettingsSection id="st-target" title={R.targetTitle} description={R.targetText}>
        {venue ? (
          <VenueFoodCostTargetForm
            venueId={venue.id}
            venueName={venue.name}
            initial={venue.target}
            hideVenue
            hint={R.targetHint}
            readOnly={!manager}
            readOnlyHint={R.targetReadOnly}
          />
        ) : noVenue}
      </SettingsSection>

      <SettingsSection id="st-po" title={R.poTemplateTitle} description={R.poTemplateText} wide>
        {venue ? (
          <PoMessageTemplateForm venueId={venue.id} venueName={venue.name} initialTemplate={venue.poTemplate} canEdit={manager} />
        ) : noVenue}
      </SettingsSection>

      <SettingsSection id="st-venues" title={multiVenue ? R.venuesTitle : R.multiTitle} description={multiVenue ? R.venuesText : undefined}>
        {multiVenue ? (
          <div className="stx-panel">
            <ul className="stx-rows">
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
          </div>
        ) : (
          <UsageStrip label={R.multiTitle} title={R.multiTitle} text={R.multiText} unlockPlan={multiVenuePlan()} showMeter={false} />
        )}
      </SettingsSection>
    </>
  );
}
