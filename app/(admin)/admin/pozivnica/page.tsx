import { redirect } from "next/navigation";
import { AdminLogo } from "@/components/admin/AdminIcon";
import { AcceptInvite } from "@/components/admin/AcceptInvite";
import { createClient } from "@/lib/supabase/server";
import { sr } from "@/lib/i18n/sr";

const t = sr.admin.invite;
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/;

/**
 * Admin invite landing. Needs a signed-in user (middleware sends anonymous
 * users to /login with this URL as `next`); the token is checked in SQL
 * against its hash, expiry and the invited email.
 */
export default async function AdminInvitePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t: token } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) {
    redirect(`/login?next=${encodeURIComponent(`/admin/pozivnica${token && TOKEN.test(token) ? `?t=${token}` : ""}`)}`);
  }
  const valid = Boolean(token && TOKEN.test(token));
  return (
    <main className="card mfa-card" id="main">
      <span className="logo">
        <AdminLogo />
      </span>
      <h1 style={{ fontSize: "var(--fs-xl)", fontWeight: 600 }}>{t.title}</h1>
      {valid ? (
        <>
          <p className="sm muted">{t.lead}</p>
          <AcceptInvite token={token!} />
        </>
      ) : (
        <p className="form-error" role="alert">
          {t.invalid}
        </p>
      )}
    </main>
  );
}
