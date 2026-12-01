import { TriangleAlert } from "lucide-react";
import { DeleteAccountButton } from "@/components/auth/DeleteAccountButton";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { requirePageRole } from "@/lib/workspace/server";

/**
 * Opasna zona (owner only, D13): one row — the existing account-deletion flow
 * (confirm word OBRIŠI + password → /api/account/delete, which cancels Paddle
 * billing and deletes the user account). Export and ownership transfer are
 * not offered (decision 6).
 */
export default async function SettingsDangerPage() {
  // Kuvar → /shift like the other šef tabs (P §15.2); šef/manager (not owner) → Moj nalog.
  await requirePageRole("chef");
  await requirePageRole("owner", "/settings/nalog");
  return (
    <section className="tb-cd st-danger" aria-labelledby="st-danger-head">
      <div className="tb-cd-h">
        <h2 id="st-danger-head" className="st-danger-title">
          <TriangleAlert aria-hidden="true" />
          {S.nav.opasna}
          <span className="st-card-lead">{S.opasna.lead}</span>
        </h2>
      </div>
      <ul className="tb-lst">
        <li>
          <span className="tb-nm">
            <b id="st-danger-title">{S.opasna.title}</b>
            <small>{S.opasna.text}</small>
          </span>
          <DeleteAccountButton showHint={false} />
        </li>
      </ul>
    </section>
  );
}
