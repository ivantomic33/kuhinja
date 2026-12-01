import { redirect } from "next/navigation";
import { MfaSetup } from "@/components/admin/MfaSetup";
import { getAdminIdentity } from "@/lib/admin/guard";

/** 2FA gate for /admin. Only admins reach the form; others get the normal app. */
export default async function AdminMfaPage() {
  const identity = await getAdminIdentity();
  if (identity.state === "anonymous") redirect("/login?next=%2Fadmin%2F2fa");
  if (identity.state === "not_admin") redirect("/dashboard");
  if (identity.state === "ok") redirect("/admin");
  return <MfaSetup />;
}
