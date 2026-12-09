import { PageHeader } from "@/components/ui/PageHeader";
import { ListLoading } from "@/components/ui/RouteStates";
import { KpiSkeletonRow, Skeleton } from "@/components/ui/Skeleton";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

/** Mirrors the list: toolbar, then supplier cards with a header and item rows. */
export default function TrebovanjeLoading() {
  return (
    <ListLoading title={t.title} className="grid gap-4">
      <PageHeader title={t.title} primary={<Skeleton className="h-11 w-44" />} />
      <KpiSkeletonRow className="stock-kpis" />
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-full md:w-[30rem]" />
        <Skeleton className="h-11 w-64" />
      </div>
      {[3, 2].map((rows, g) => (
        <div key={g} className="overflow-hidden rounded-[14px] border border-border bg-card">
          <div className="flex h-14 items-center gap-3 bg-[var(--card-2)] px-4">
            <Skeleton className="size-5" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="ml-auto h-4 w-28" />
          </div>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex h-[68px] items-center gap-3 border-t border-border px-4">
              <Skeleton className="size-5" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-11 w-36" />
            </div>
          ))}
        </div>
      ))}
    </ListLoading>
  );
}
