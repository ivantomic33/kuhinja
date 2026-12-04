import Link from "next/link";
import { CheckCircle2, ChevronRight, ClipboardList, ListChecks, PackageOpen, Timer, Users } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { NewTemplateButton } from "@/components/shift/NewTemplateButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { WorkspaceHero, workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { shiftPageSr as S } from "@/lib/i18n/people-pages";
import { cn } from "@/lib/utils/cn";
import "./shift.css";

/**
 * Smena without any template (§9.5, I2 (a)): the same anatomy as a running shift —
 * progress 0/0, the checklist card (with the empty message), the Na smeni / Fali za danas
 * side cards and Kraj smene — with empty values. Static copy only, no extra loads.
 */
export function ShiftEmpty({ isChef, venueId, todayLabel }: { isChef: boolean; venueId: string | null; todayLabel: string }) {
  const progress = S.progress.replace("{done}", "0").replace("{total}", "0");
  return (
    <SpotlightGroup className={cn("sh-page ws-page", fx.page)}>
      <WorkspaceHero
        id="shift-title"
        title={S.title}
        lead={todayLabel}
        icon={<ListChecks />}
        orbit={[<Timer key="t" />, <Users key="u" />, <PackageOpen key="p" />]}
      />
      <div className="sh-grid">
        <div className="grid gap-4">
          <section data-spotlight className="tp-card tb-cd fx-spot-border sh-progress">
            <div className="sh-progress-row">
              <span className="sh-hero-ic" aria-hidden="true"><ListChecks /></span>
              <span className="sh-progress-txt">
                <b>{progress}</b>
                <span>{S.remaining.replace("{n}", "0")}</span>
              </span>
              <strong className="sh-pct" aria-hidden="true">0%</strong>
            </div>
            <div className="sh-bar" role="progressbar" aria-valuemin={0} aria-valuemax={0} aria-valuenow={0} aria-label={progress}>
              <span style={{ width: "0%" }} />
            </div>
          </section>
          <section data-spotlight className="tp-card tb-cd fx-spot-border">
            <EmptyState
              icon={<ClipboardList />}
              title={S.emptyTitle}
              description={isChef ? S.emptyText : `${S.emptyText} ${S.emptyCook}`}
              action={isChef ? <NewTemplateButton venueId={venueId} currentCount={0} /> : undefined}
            />
          </section>
        </div>
        <div className="grid content-start gap-4">
          <section data-spotlight className="tp-card tb-cd fx-spot-border sh-side">
            <div className="sh-side-head">
              <h2><span className="sh-side-ic" aria-hidden="true"><Users /></span>{S.onShift} <span className="count-pill">0</span></h2>
              <Link className="sh-link" href="/raspored">{isChef ? S.scheduleLink : S.myShiftsLink}<ChevronRight className="size-4" aria-hidden="true" /></Link>
            </div>
            <ul className="sh-list">
              <li><span className="sh-nm"><small>{S.emptyCrew}</small></span></li>
            </ul>
          </section>
          <section data-spotlight className="tp-card tb-cd fx-spot-border sh-side">
            <div className="sh-side-head">
              <h2><span className="sh-side-ic" aria-hidden="true"><PackageOpen /></span>{S.shortages}</h2>
              <Link className="sh-link" href="/trebovanje">{S.trebovanjeLink}<ChevronRight className="size-4" aria-hidden="true" /></Link>
            </div>
            <ul className="sh-list">
              <li><span className="sh-nm"><small>{S.emptyShortages}</small></span></li>
            </ul>
          </section>
        </div>
      </div>
      <section className="tp-card sh-end">
        <div>
          <b>{S.endTitle}</b>
          <small>{S.emptyEnd}</small>
        </div>
        <div className="sh-end-actions">
          <PrimaryButton variant="secondary" disabled leftIcon={<CheckCircle2 className="size-5" aria-hidden="true" />}>
            {S.endButton}
          </PrimaryButton>
        </div>
      </section>
    </SpotlightGroup>
  );
}
