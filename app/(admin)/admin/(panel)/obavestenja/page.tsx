import { BannerEditor } from "@/components/admin/BannerEditor";
import { DeniedCard, LoadError, PageHead } from "@/components/admin/ui";
import { loadBanners } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.obavestenja;

export default async function AdminBannersPage() {
  const { session, allowed, title } = await adminPage("obavestenja");
  if (!allowed) return <DeniedCard role={session.role} page="obavestenja" pageTitle={title} />;
  const result = await loadBanners(session);
  return (
    <>
      <PageHead title={t.title} lead={t.lead} />
      {result.data ? <BannerEditor banners={result.data.banners ?? []} audience={result.data.audience ?? {}} nowIso={new Date().toISOString()} /> : <LoadError />}
    </>
  );
}
