import { AdminIcon } from "@/components/admin/AdminIcon";
import { MaintenanceEditor } from "@/components/admin/MaintenanceEditor";
import { DangerSwitchRow } from "@/components/admin/switches";
import { DeniedCard, LoadError, PageHead } from "@/components/admin/ui";
import { formatNumericDate, formatTime } from "@/lib/admin/format";
import { loadOverview } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.odrzavanje;

export default async function AdminMaintenancePage() {
  const { session, allowed, title } = await adminPage("odrzavanje");
  if (!allowed) return <DeniedCard role={session.role} page="odrzavanje" pageTitle={title} />;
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
  const lastOn = s.maintenance_last_on_at ?? null;
  const lastOff = s.maintenance_last_off_at ?? null;
  const lastBy = s.maintenance_last_by ?? null;
  const lastUsed =
    lastOn && lastOff && Date.parse(lastOff) > Date.parse(lastOn) && lastBy ? (
      <small>{t.lastUsed(formatNumericDate(lastOn), formatTime(lastOn), formatTime(lastOff), lastBy)}</small>
    ) : null;
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      <section className="dz mb16">
        <div className="dzh">
          <AdminIcon name="alert" className="ico-5" />
          <h2>{srAdmin.pristup.danger}</h2>
          <p>{t.dangerSub}</p>
        </div>
        <DangerSwitchRow
          switchKey="maintenance"
          name={t.mode}
          text={t.modeText}
          on={s.maintenance.enabled}
          canEdit={session.role === "owner"}
          userCount={result.data.kpis.total_users}
          autoOffAt={s.maintenance_auto_off_at ?? null}
          extra={lastUsed}
        />
      </section>
      <MaintenanceEditor
        initial={{
          title: s.maintenance.title,
          message: s.maintenance.message,
          eta: s.maintenance.eta,
          autoOffAt: s.maintenance_auto_off_at ?? null,
        }}
      />
    </>
  );
}
