import Link from "next/link";
import { CircleHelp, LifeBuoy } from "lucide-react";
import { TicketDesk } from "@/components/support/TicketDesk";
import "@/components/support/support.css";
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

  return (
    <>
      <header className="sp-hero">
        <div className="sp-hero-main">
          <span className="sp-hero-ic" aria-hidden="true"><LifeBuoy /></span>
          <div className="min-w-0">
            <h1>Podrška</h1>
            <p>Pošalji tiket i prati odgovore podrške na jednom mestu.</p>
          </div>
        </div>
        <div className="sp-hero-links">
          <Link href="/faq" className="sp-btn focus-ring">
            <CircleHelp aria-hidden="true" />
            Česta pitanja
          </Link>
        </div>
      </header>
      {inbox ? (
        <TicketDesk {...inbox} requestedId={search.id} page={search.page} messages={messages} messagesPage={search.messagesPage} />
      ) : <p role="alert" className="text-sm text-danger-text">Tiketi nisu učitani. Osveži stranicu i pokušaj ponovo.</p>}
    </>
  );
}
