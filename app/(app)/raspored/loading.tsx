import { WorkspaceSkeleton } from "@/components/ui/RouteStates";
import * as sr from "@/lib/i18n/sr";

const copy = sr.listStates.schedule;

export default function ScheduleLoading() {
  return <WorkspaceSkeleton title={copy.title} description={copy.description} />;
}
