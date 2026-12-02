import { notFound, redirect } from "next/navigation";
import { MfaSetup } from "@/components/admin/MfaSetup";
import { getAdminIdentity } from "@/lib/admin/guard";

/** Only active admins can reach the 2FA form. */
export default async function AdminMfaPage() {
  const identity = await getAdminIdentity();
  if (identity.state === "anonymous" || identity.state === "not_admin") notFound();
  if (identity.state === "ok") redirect("/admin");
  return <MfaSetup />;
}
