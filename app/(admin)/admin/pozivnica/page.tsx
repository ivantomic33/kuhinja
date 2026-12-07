import { notFound, redirect } from "next/navigation";
import { AdminLogo } from "@/components/admin/AdminIcon";
import { AcceptInvite } from "@/components/admin/AcceptInvite";
import { ADMIN_INVITE_PATH, isAdminInviteToken } from "@/lib/admin/invite";
import { createClient } from "@/lib/supabase/server";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.invite;

/**
 * Admin invite landing. Needs a signed-in user (middleware sends anonymous
 * users to /login with this URL as `next`); the token is checked in SQL
 * against its hash, expiry and the invited email.
 */
export default async function AdminInvitePage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t: token } = await searchParams;
  if (!isAdminInviteToken(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) {
    redirect(`/login?next=${encodeURIComponent(`${ADMIN_INVITE_PATH}?t=${token}`)}`);
  }
  return (
    <main className="card mfa-card" id="main">
      <span className="logo">
        <AdminLogo />
      </span>
      <h1 style={{ fontSize: "var(--fs-xl)", fontWeight: 600 }}>{t.title}</h1>
      <p className="sm muted">{t.lead}</p>
      <AcceptInvite token={token} />
    </main>
  );
}
