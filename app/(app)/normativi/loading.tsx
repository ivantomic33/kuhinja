import { WorkspaceSkeleton } from "@/components/ui/RouteStates";
import { normativiSr } from "@/lib/i18n/normativi";

export default function NormativiLoading() {
  return (
    <WorkspaceSkeleton
      title={normativiSr.title}
      description={normativiSr.subtitle}
    />
  );
}
