import Link from "next/link";
import { DeniedCard, LoadError, PageHead, fmt } from "@/components/admin/ui";
import { StaffTools } from "@/components/support/StaffTools";
import { TicketDesk } from "@/components/support/TicketDesk";
import { loadTicketAdminExtra } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { countAdminSupportTickets, loadAdminSupportTickets, loadSupportMessages, readSupportSearch } from "@/lib/support/loaders";
import { TICKET_STATUS_LABEL } from "@/lib/support/tickets";

const statuses = ["waiting_support", "waiting_user", "resolved"] as const;

export default async function AdminTicketsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, allowed, title } = await adminPage("tiketi");
  if (!allowed) return <DeniedCard role={session.role} page="tiketi" pageTitle={title} />;
  const search = readSupportSearch(await searchParams);
  const [inbox, counts] = await Promise.all([
    loadAdminSupportTickets(session.supabase, search),
    Promise.all(statuses.map(async (status) => ({
      status,
      count: await countAdminSupportTickets(session.supabase, status),
    }))),
  ]);
  const selectedId = inbox?.selected?.id ?? null;
  const [messages, extraResult] = await Promise.all([
    selectedId ? loadSupportMessages(session.supabase, selectedId, search.messagesPage) : Promise.resolve(null),
    inbox ? loadTicketAdminExtra(session, inbox.rows.map((r) => r.id).slice(0, 60), selectedId) : Promise.resolve(null),
  ]);
  // Missing migration or RPC error: the desk still works without staff tools.
  const extra = extraResult?.data ?? null;
  const selectedMeta = selectedId ? extra?.meta[selectedId] : undefined;

  return (
    <>
      <PageHead
        title={title}
        lead="Pregledaj probleme korisnika i odgovori kao Podrška."
        actions={<Link className="btn btn-o" href="/admin/dnevnik?action=support">Dnevnik tiketa</Link>}
      />
      <dl className="grid mb16" aria-label="Tiketi po statusu">
        {counts.map(({ status, count }) => (
          <div key={status} className="card kpi c4">
            <dt className="l">{TICKET_STATUS_LABEL[status]}</dt>
            <dd className="v">{count === null ? <span className="sm">Nedostupno</span> : fmt(count)}</dd>
          </div>
        ))}
      </dl>
      {inbox ? (
        <TicketDesk
          staff
          {...inbox}
          requestedId={search.id}
          page={search.page}
          messages={messages}
          messagesPage={search.messagesPage}
          staffMeta={extra?.meta}
          templates={extra?.canned}
          staffPanel={
            extra && selectedId ? (
              <StaffTools
                key={selectedId}
                ticketId={selectedId}
                assignedTo={selectedMeta?.assigned_to ?? null}
                tags={selectedMeta?.tags ?? []}
                notes={extra.notes}
                admins={extra.admins}
                canned={extra.canned}
                me={extra.me}
                canEdit
              />
            ) : null
          }
        />
      ) : <LoadError />}
    </>
  );
}
