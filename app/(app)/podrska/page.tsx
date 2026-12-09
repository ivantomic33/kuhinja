import { SupportWorkspace } from "@/components/support/SupportWorkspace";
import { requireUser } from "@/lib/auth/require-user";
import { loadSupportMessages, loadSupportTickets, readSupportSearch } from "@/lib/support/loaders";
import { createClient } from "@/lib/supabase/server";

export default async function SupportPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const search = readSupportSearch(await searchParams);
  const supabase = await createClient();
  const inbox = await loadSupportTickets(supabase, user.id, search);
  const messages = inbox?.selected ? await loadSupportMessages(supabase, inbox.selected.id, search.messagesPage) : null;

  if (!inbox) {
    return (
      <>
        <h1 className="sr-only">Podrška</h1>
        <p role="alert" className="text-sm text-danger-text">Tiketi nisu učitani. Osveži stranicu i pokušaj ponovo.</p>
      </>
    );
  }
  return (
    <SupportWorkspace
      {...inbox}
      requestedId={search.id}
      page={search.page}
      messages={messages}
      messagesPage={search.messagesPage}
      compose={search.compose}
    />
  );
}
