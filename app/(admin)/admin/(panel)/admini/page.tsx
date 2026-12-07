import { AdminIcon } from "@/components/admin/AdminIcon";
import { AdminRoleSelect, InviteAdmin, RemoveButton, RevokeInviteButton } from "@/components/admin/AdminsManager";
import { DeniedCard, LoadError, PageHead, initials } from "@/components/admin/ui";
import { formatNumericDate, formatRelativeDay } from "@/lib/admin/format";
import { loadAdmins } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { ADMIN_ROLE_LABEL, isAdminRole } from "@/lib/admin/roles";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.admini;

export default async function AdminAdminsPage() {
  const { session, allowed, title } = await adminPage("admini");
  if (!allowed) return <DeniedCard role={session.role} page="admini" pageTitle={title} />;
  const result = await loadAdmins(session);
  const head = <PageHead title={t.title} lead={t.lead} actions={<InviteAdmin />} />;
  if (!result.data) {
    return (
      <>
        {head}
        <LoadError />
      </>
    );
  }
  const { admins, invites } = result.data;
  const now = new Date();
  return (
    <>
      {head}
      <section className="card mb16">
        <div style={{ overflowX: "auto" }}>
          <table className="tbl">
            <thead>
              <tr>
                {t.headers.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => {
                const self = a.user_id === session.userId;
                const roleLabel = isAdminRole(a.role) ? ADMIN_ROLE_LABEL[a.role] : a.role;
                return (
                  <tr key={a.user_id}>
                    <td>
                      <div className="u">
                        <span className="avatar">{initials(a.name)}</span>
                        <span>
                          <b>
                            {a.name}
                            {self ? (
                              <>
                                {" "}
                                <span className="dim" style={{ fontWeight: 400 }}>
                                  {t.you}
                                </span>
                              </>
                            ) : null}
                          </b>
                          <small>{a.email}</small>
                        </span>
                      </div>
                    </td>
                    <td>{self ? <span className="badge manual">{roleLabel}</span> : <AdminRoleSelect userId={a.user_id} name={a.name} role={a.role} />}</td>
                    <td>
                      <span className={`badge ${a.mfa ? "badge-success" : "badge-warning"}`}>{a.mfa ? t.mfaOn : t.mfaOff}</span>
                    </td>
                    <td className="sm">
                      {a.last_sign_in_at ? (
                        <>
                          {formatRelativeDay(a.last_sign_in_at, now)}
                          {a.last_ip ? (
                            <>
                              {" · "}
                              <span className="mono">{a.last_ip}</span>
                            </>
                          ) : null}
                        </>
                      ) : (
                        <span className="dim">{t.neverSignedIn}</span>
                      )}
                    </td>
                    <td className={self ? "num dim xs" : "num"}>{self ? t.selfRole : <RemoveButton userId={a.user_id} name={a.name} />}</td>
                  </tr>
                );
              })}
              {invites.map((inv) => {
                const days = Math.max(0, Math.ceil((Date.parse(inv.expires_at) - now.getTime()) / 86_400_000));
                return (
                  <tr key={inv.id}>
                    <td>
                      <div className="u">
                        <span className="avatar" style={{ background: "transparent", border: "1px dashed var(--border-strong)" }}>
                          ?
                        </span>
                        <span>
                          <b>{inv.email}</b>
                          <small>{t.invited(formatNumericDate(inv.created_at), days)}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="badge">{isAdminRole(inv.role) ? ADMIN_ROLE_LABEL[inv.role] : inv.role}</span>
                    </td>
                    <td className="dim">—</td>
                    <td className="sm dim">{t.neverSignedIn}</td>
                    <td className="num">
                      <RevokeInviteButton id={inv.id} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="roles3">
        {t.roles.map((r) => (
          <div className="card" key={r.name}>
            <h3>
              <AdminIcon name="shield" />
              {r.name}
            </h3>
            <ul>
              {r.yes.map((x) => (
                <li className="y" key={x}>
                  <AdminIcon name="check" />
                  <span>{x}</span>
                </li>
              ))}
              {r.no.map((x) => (
                <li className="n" key={x}>
                  <AdminIcon name="x" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
