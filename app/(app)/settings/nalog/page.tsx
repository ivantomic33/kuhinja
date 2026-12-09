import Link from "next/link";
import { KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { MarketingConsentSwitch } from "@/components/settings/MarketingConsentSwitch";
import { SecurityFactors } from "@/components/settings/SecurityFactors";
import { AvatarUpload } from "@/components/settings/AvatarUpload";
import { SettingsAccountForm } from "@/components/settings/SettingsAccountForm";
import { initialsFrom } from "@/components/layout/shell-types";
import { avatarUrl } from "@/lib/profile/avatar";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { SignOutEverywhereButton } from "@/components/settings/SignOutEverywhereButton";
import { StatusChip } from "@/components/ui/Chip";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { hasMarketingConsent } from "@/lib/legal/consent";
import { createClient, getServerUser } from "@/lib/supabase/server";

const N = S.nalog;

/**
 * Moj nalog i bezbednost (all roles, §9.12): Profil, Bezbednost (lozinka,
 * email, 2FA app/SMS, Google, Odjavi sa svih → scope global), footer local sign-out. "Obriši nalog"
 * lives in Opasna zona (owner) — D13.
 */
export default async function MyAccountPage() {
  const user = await getServerUser();
  const displayName = (user?.user_metadata?.full_name as string | undefined) || "";
  // Supabase keeps the linked sign-in providers in app_metadata (email, google…).
  const meta = user?.app_metadata as { provider?: string; providers?: string[] } | undefined;
  const providers = new Set(meta?.providers ?? (meta?.provider ? [meta.provider] : []));
  const hasGoogle = providers.has("google");
  const googleOnly = hasGoogle && !providers.has("email");
  // A failed read shows the switch off; turning it on records the current version.
  const supabase = await createClient();
  const [marketingOptIn, profile, plan] = await Promise.all([
    user ? hasMarketingConsent(supabase, user.id).catch(() => false) : false,
    user ? Promise.resolve(supabase.from("profiles").select("avatar_version").eq("id", user.id).maybeSingle()).catch(() => null) : null,
    getPlanDetails().then((details) => details.plan).catch(() => "free" as const),
  ]);
  const photo = user && profile && !profile.error ? avatarUrl(user.id, profile.data?.avatar_version) : null;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="tp-card st-card">
        <h2 className="st-card-title"><span className="tb-ic" aria-hidden="true"><UserRound /></span>{N.profileTitle}</h2>
        <AvatarUpload initialUrl={photo} initials={initialsFrom(displayName || user?.email)} verified={plan !== "free"} />
        <SettingsAccountForm initialName={displayName} email={user?.email ?? ""} />
      </section>

      <section className="tb-cd" aria-labelledby="st-email-title">
        <div className="tb-cd-h">
          <h2 id="st-email-title"><span className="tb-ic" aria-hidden="true"><Mail /></span>{N.emailTitle}</h2>
        </div>
        <ul className="tb-lst st-sec-list">
          <MarketingConsentSwitch initialOptIn={marketingOptIn} />
        </ul>
      </section>

      <section className="tb-cd" aria-labelledby="st-security-title">
        <div className="tb-cd-h">
          <h2 id="st-security-title"><span className="tb-ic" aria-hidden="true"><ShieldCheck /></span>{N.securityTitle}</h2>
        </div>
        <ul className="tb-lst st-sec-list">
          <li>
            <span className="tb-nm">
              <b>{N.password}</b>
              <small>{googleOnly ? N.passwordGoogle : N.passwordHint}</small>
            </span>
            <span className="shrink-0">
              <Link href="/reset-password" className="st-btn-sm focus-ring">
                <KeyRound aria-hidden="true" />{N.changePassword}
              </Link>
            </span>
          </li>
          <SecurityFactors email={user?.email ?? ""} />
          {hasGoogle ? (
            <li>
              <span className="tb-nm"><b>{N.google}</b></span>
              <StatusChip tone="ok">{N.linked}</StatusChip>
            </li>
          ) : null}
          <li>
            <span className="tb-nm">
              <b>{N.devices}</b>
              <small>{N.devicesHint}</small>
            </span>
            <SignOutEverywhereButton />
          </li>
        </ul>
        <div className="tb-cd-f">
          <span className="text-ui-sm text-text-2">{N.footer}</span>
          <SignOutButton label={N.signOut} variant="outline" compact />
        </div>
      </section>
    </div>
  );
}
