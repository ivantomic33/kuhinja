import { DeniedCard, LoadError, PageHead } from "@/components/admin/ui";
import { TicketDesk } from "@/components/support/TicketDesk";
import { adminPage } from "@/lib/admin/page";
import { loadAdminSupportTickets, loadSupportMessages, readSupportSearch } from "@/lib/support/loaders";

export default async function AdminTicketsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, allowed, title } = await adminPage("tiketi");
  if (!allowed) return <DeniedCard role={session.role} page="tiketi" pageTitle={title} />;
  const search = readSupportSearch(await searchParams);
  const inbox = await loadAdminSupportTickets(session.supabase, search);
  const messages = inbox?.selected ? await loadSupportMessages(session.supabase, inbox.selected.id, search.messagesPage) : null;

  return (
    <>
      <PageHead title={title} lead="Pregledaj probleme korisnika i odgovori kao Support." />
      {inbox ? (
        <TicketDesk staff {...inbox} requestedId={search.id} page={search.page} messages={messages} messagesPage={search.messagesPage} />
      ) : <LoadError />}
    </>
  );
}
