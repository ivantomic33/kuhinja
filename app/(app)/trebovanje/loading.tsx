import { PageHeader } from "@/components/ui/PageHeader";
import { ListLoading } from "@/components/ui/RouteStates";
import { KpiSkeletonRow, Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

export default function TrebovanjeLoading() {
  return (
    <ListLoading title={t.title}>
      <PageHeader title={t.title} primary={<Skeleton className="h-11 w-44" />} />
      <KpiSkeletonRow className="stock-kpis" />
      <Skeleton className="h-11 w-full md:w-1/2" />
      <TableSkeleton rows={4} />
    </ListLoading>
  );
}
