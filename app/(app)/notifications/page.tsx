import { NotificationList } from "@/components/notifications/NotificationList";
import { PageHeader } from "@/components/ui/PageHeader";
import { toNotifications, type AlertRow } from "@/lib/alerts/notifications";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole, resolveActiveWorkspace } from "@/lib/workspace/server";

export default async function NotificationsPage() {
  // Alerts carry costs: chef+ only (cook price isolation).
  await requirePageRole("chef");
  const [workspace, supabase] = await Promise.all([resolveActiveWorkspace(), createClient()]);

  const result = workspace
    ? await supabase
        .from("alerts")
        .select("id, kind, subject_id, payload, created_at, read_at")
        .eq("workspace_id", workspace.workspaceId)
        .order("created_at", { ascending: false })
        .limit(100)
    : null;
  const items = result?.data ? toNotifications(result.data as AlertRow[]) : [];
  const unread = items.filter((item) => item.unread).length;

  return (
    <section className="grid gap-5">
      <PageHeader
        title="Obaveštenja"
        lead={[unread ? `${unread} nepročitano` : "Sve je pročitano", "promene troška, food cost i zalihe"]}
      />
      {result?.error ? <p role="alert">Obaveštenja nisu učitana.</p> : null}
      {!result?.error ? <NotificationList items={items} /> : null}
    </section>
  );
}
