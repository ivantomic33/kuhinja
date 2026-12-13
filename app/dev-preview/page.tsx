import { notFound } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { RecipesWorkspace } from "@/components/recipes/RecipesWorkspace";
import { ScheduleWorkspace } from "@/components/schedule/ScheduleWorkspace";
import { ShiftChecklist } from "@/components/shift/ShiftChecklist";
import { PopisWorkspace } from "@/components/stock/PopisWorkspace";
import { TutorialGuide } from "@/components/tutorial/TutorialGuide";
import "@/components/tutorial/tutorial.css";
import { dehydrateQuery, Hydrate } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { DevPreview } from "./DevPreview";
import { dashboardFixture, recipesFixture, popisRowsFixture, scheduleFixture, shiftFixture } from "./fixtures";

/**
 * Dev-only design preview: the real app shell + a page on sample data (no session, no Supabase reads).
 * `?tab=recepti|smena|raspored|academy|popis` switches the page. 404 outside `next dev`; middleware only classifies it as public in development.
 */
export default async function DevPreviewPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { tab } = await searchParams;

  if (tab === "recepti") {
    const { list, stats } = recipesFixture();
    const listKey = queryKeys.recipesList("v1", { query: list.query, page: list.page, pageSize: list.pageSize, sort: list.sort });
    return (
      <DevPreview>
        <Hydrate state={dehydrateQuery(listKey, list)}>
          <RecipesWorkspace canSeeInsights venueId="v1" initialListKey={listKey} target={{ min: 28, max: 32 }} stats={stats} />
        </Hydrate>
      </DevPreview>
    );
  }

  if (tab === "popis") {
    return <DevPreview><PopisWorkspace venueId="v1" initialRows={popisRowsFixture()} lastPopisAt={null} locked={false} userId="u1" loadError={false} /></DevPreview>;
  }

  if (tab === "academy") {
    return <DevPreview><TutorialGuide cook={false} locks={{}} /></DevPreview>;
  }

  if (tab === "raspored") {
    return <DevPreview><ScheduleWorkspace data={scheduleFixture()} weekSales={300_000} /></DevPreview>;
  }

  if (tab === "smena") {
    const s = shiftFixture();
    return (
      <DevPreview>
        <ShiftChecklist
          templateId="t1" templateName="Jutarnja priprema" venueId="v1" userId="u1" timerLimit={null}
          items={s.items} initialRun={s.run} initialCheckedAt={s.checkedAt}
          templates={[{ id: "t1", name: "Jutarnja priprema" }]} todayLabel="Subota, 12.12.2026."
          canPrint myShift={s.crew.myShift} crew={s.crew} shortages={s.shortages}
        />
      </DevPreview>
    );
  }

  const f = dashboardFixture();
  return (
    <DevPreview>
      <Hydrate state={dehydrateQuery(queryKeys.dashboard(null), f.data)}>
        <DashboardClient
          venueId={null}
          recipeCosts={Promise.resolve(f.recipeCosts)}
          heroSales={Promise.resolve(f.heroSales)}
          today={Promise.resolve(f.today)}
          brief={Promise.resolve(f.brief)}
        />
      </Hydrate>
    </DevPreview>
  );
}
