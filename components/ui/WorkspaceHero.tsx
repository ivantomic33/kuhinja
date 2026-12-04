import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./workspace-fx.module.css";

/**
 * Page hero for workspace pages (Recepti, Sastojci…): heat lamp, sparks, aurora and a
 * decorative plate with three orbiting icons. Render inside a SpotlightGroup with
 * className={workspaceFx.page} so the cursor glow and the glass cards work.
 */
export function WorkspaceHero({ id, title, pill, lead, actions, icon, orbit }: {
  id: string;
  title: string;
  pill?: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
  /** Icon in the glowing centre of the plate. */
  icon: ReactNode;
  /** Three icons on the orbit. */
  orbit: [ReactNode, ReactNode, ReactNode];
}) {
  return (
    <section data-spotlight className={cn("fx-beam fx-beam-thick", styles.hero)} aria-labelledby={id}>
      <span aria-hidden="true" className={styles.heroAurora} />
      <span aria-hidden="true" className={cn("landing-tiles", styles.heroLayer, styles.heroTiles)} />
      <span aria-hidden="true" className={cn("fx-lamp", styles.heroLamp)}>
        <span className="fx-lamp-glow" />
        <span className="fx-lamp-cone" />
        <span className="fx-lamp-bar" />
      </span>
      <span aria-hidden="true" className={cn("fx-embers", styles.heroLamp)}>
        {Array.from({ length: 14 }, (_, i) => <span key={i} />)}
      </span>
      <span aria-hidden="true" className={cn("fx-hero-grid", styles.heroLayer)} />
      <div className={styles.heroMain}>
        {pill ? (
          <p className={cn("landing-enter", styles.pill)}>
            <span aria-hidden="true" className={cn("landing-ping", styles.pillDot)} />
            <span className="tabular-nums">{pill}</span>
          </p>
        ) : null}
        <h1 id={id} className={cn("landing-enter landing-enter-d1", styles.title)}>
          <span className="fx-gradient-text">{title}</span>
        </h1>
        <p className={cn("landing-enter landing-enter-d2", styles.lead)}>{lead}</p>
        {actions ? <div className={cn("landing-enter landing-enter-d3", styles.heroActs)}>{actions}</div> : null}
      </div>
      <div aria-hidden="true" className={styles.plate}>
        <span className={styles.plateRing} />
        <span className={cn(styles.plateRing, styles.plateRing2)} />
        <span className={styles.plateCore}>{icon}</span>
        <span className={styles.orbit}>
          {orbit.map((node, i) => <span key={i} className={styles.orbitChip}>{node}</span>)}
        </span>
      </div>
    </section>
  );
}

/** Classes for the page wrapper (`page`), the KPI grid (`kpis`), the list panel (`panel`) and the CTA (`cta`). */
export { styles as workspaceFx };
