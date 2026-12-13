import { NAV_ROUTES } from "@/components/layout/nav-routes";
import "./landing-fx.css";

/** Every working-area module of the app (account pages left out). */
const modules = NAV_ROUTES.filter((route) => route.key !== "podesavanja");

function ModuleList({ duplicate = false }: { duplicate?: boolean }) {
  return (
    <ul
      aria-hidden={duplicate || undefined}
      data-dup={duplicate ? "" : undefined}
      className="flex shrink-0 gap-3 pr-3"
    >
      {modules.map(({ key, label, icon: Icon, soon }) => (
        <li
          key={key}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface/80 px-4 py-2 text-sm font-medium text-text-2"
        >
          <Icon aria-hidden="true" className="size-4 text-accent" />
          {label}
          {soon ? <span className="tp-lock">Uskoro</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Infinite strip with the app's modules; never pauses, wraps under reduced motion. */
export function ModuleMarquee() {
  return (
    <section aria-label="Moduli u aplikaciji" className="flex flex-col items-center gap-4">
      <div className="fx-marquee w-full overflow-hidden py-1">
        <div className="fx-marquee-track">
          <ModuleList />
          <ModuleList duplicate />
        </div>
      </div>
    </section>
  );
}
