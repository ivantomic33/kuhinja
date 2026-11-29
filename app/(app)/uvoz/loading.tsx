import { WorkspaceSkeleton } from "@/components/ui/RouteStates";
import { posImportSr } from "@/lib/i18n/pos-import";

export default function PosImportLoading() {
  return (
    <WorkspaceSkeleton
      title={posImportSr.title}
      description={posImportSr.subtitle}
    />
  );
}
