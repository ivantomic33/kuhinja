import { AuthShell } from "@/components/auth/AuthShell";
import { FormSkeleton } from "@/components/ui/RouteStates";
import * as sr from "@/lib/i18n/sr";

export default function Loading() {
  return <AuthShell title={sr.auth.signUp}><FormSkeleton fields={4} /></AuthShell>;
}
