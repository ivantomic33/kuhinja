import { PickerSkeleton } from "@/components/ui/RouteStates";
import * as sr from "@/lib/i18n/sr";

export default function Loading() {
  return <PickerSkeleton title={sr.scaler.title} description={sr.listStates.scaler.description} />;
}
