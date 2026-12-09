import { DeleteAccountButton } from "@/components/auth/DeleteAccountButton";
import { SettingsSection } from "@/components/settings/SettingsSection";
import * as sr from "@/lib/i18n/sr";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { requirePageRole } from "@/lib/workspace/server";

/**
 * Opasna zona (owner only, D13): the existing account-deletion flow
 * (confirm word OBRIŠI + password → /api/account/delete, which cancels Paddle
 * billing and deletes the user account). Export and ownership transfer are
 * not offered (decision 6).
 */
export default async function SettingsDangerPage() {
  // Kuvar → /shift like the other šef tabs (P §15.2); šef/manager (not owner) → Moj nalog.
  await requirePageRole("chef");
  await requirePageRole("owner", "/settings/nalog");
  return (
    <SettingsSection id="st-danger" title={S.opasna.sectionTitle} description={S.opasna.lead} tone="danger">
      <div className="stx-panel is-danger">
        <ul className="stx-consequences" aria-label={S.opasna.consequences}>
          {sr.auth.deleteAccountData.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="stx-danger-row">
          <div className="min-w-0">
            <b>{S.opasna.title}</b>
            <small>{S.opasna.text}</small>
          </div>
          <DeleteAccountButton showHint={false} />
        </div>
      </div>
    </SettingsSection>
  );
}
