import { CampaignEditor } from "@/components/admin/CampaignEditor";
import { DeniedCard, LoadError, PageHead } from "@/components/admin/ui";
import { countMarketingRecipients } from "@/lib/email/marketing";
import { adminPage } from "@/lib/admin/page";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.kampanje;

// shortcut: sends one by one inside the request, fine for a few hundred recipients; move to a queue/cron past that.
export const maxDuration = 300;

export default async function AdminCampaignsPage() {
  const { session, allowed, title } = await adminPage("kampanje");
  if (!allowed) return <DeniedCard role={session.role} page="kampanje" pageTitle={title} />;
  const count = await countMarketingRecipients().catch(() => null);
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      {count === null ? <LoadError /> : <CampaignEditor recipients={count} adminEmail={session.email ?? ""} />}
    </>
  );
}
