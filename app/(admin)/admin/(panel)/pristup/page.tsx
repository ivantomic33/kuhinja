import { AdminIcon } from "@/components/admin/AdminIcon";
import { Countdown } from "@/components/admin/Countdown";
import { DangerSwitchRow, TurnOnConfirmationButton } from "@/components/admin/switches";
import { DeniedCard, LoadError, PageHead } from "@/components/admin/ui";
import { formatNumericDate, formatRelativeDay, formatTime } from "@/lib/admin/format";
import { loadOverview } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { sr } from "@/lib/i18n/sr";

const t = sr.admin.pristup;

export default async function AdminAccessPage() {
  const { session, allowed, title } = await adminPage("pristup");
  if (!allowed) return <DeniedCard role={session.role} page="pristup" pageTitle={title} />;
  const result = await loadOverview(session);
  if (!result.data) {
    return (
      <>
        <PageHead title={t.title} lead={t.lead} />
        <LoadError />
      </>
    );
  }
  const s = result.data.settings;
  const signupOff = result.data.last_changes?.["settings.signup_off"];
  const resume = s.email_confirmation_resume_at;
  const canEdit = session.role === "owner";
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      <section className="dz">
        <div className="dzh">
          <AdminIcon name="alert" className="ico-5" />
          <h2>{t.danger}</h2>
          <p>{t.dangerSub}</p>
        </div>
        <DangerSwitchRow switchKey="login" name={t.login} text={t.loginText} on={s.login_enabled} canEdit={canEdit} extra={<small>{t.loginNote}</small>} />
        <DangerSwitchRow
          switchKey="signup"
          name={t.signup}
          text={t.signupText}
          on={s.signup_enabled}
          canEdit={canEdit}
          extra={
            !s.signup_enabled && signupOff ? <small>{t.signupOffBy(signupOff.by, formatRelativeDay(signupOff.at), signupOff.reason)}</small> : null
          }
        />
        <DangerSwitchRow
          switchKey="confirmation"
          name={t.confirmation}
          text={t.confirmationText}
          on={s.email_confirmation_required}
          // Locked on (security): only an older "temporarily off" row can still be turned back on.
          canEdit={canEdit && !s.email_confirmation_required}
          extra={
            s.email_confirmation_required || !resume ? (
              <small>{t.confirmationHelp}</small>
            ) : (
              <div className="tmpbox">
                <AdminIcon name="alert" />
                <span>
                  {t.tmpBox(formatNumericDate(resume), formatTime(resume))[0]}
                  <b>{t.tmpBox(formatNumericDate(resume), formatTime(resume))[1]}</b>
                  {t.tmpBox(formatNumericDate(resume), formatTime(resume))[2]}
                  <Countdown until={resume} />
                </span>
                {canEdit ? <TurnOnConfirmationButton /> : null}
              </div>
            )
          }
        />
      </section>
      <div className="callout i mt16">
        <AdminIcon name="info" />
        <div>
          <b>{t.callout[0]}</b>
          {t.callout[1]}
        </div>
      </div>
    </>
  );
}
