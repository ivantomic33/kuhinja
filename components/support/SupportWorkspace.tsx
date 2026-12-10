import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleHelp, Inbox, Plus } from "lucide-react";
import { clockTime, compactTime, dayLabel, fullTime, sameDay, shortTicketId } from "@/lib/support/format";
import { supportHref, TICKET_STATUS_LABEL, type SupportMessage, type SupportTicket, type TicketStatus } from "@/lib/support/tickets";
import {
  CopyTicketId,
  DetailsClose,
  DetailsPanel,
  DetailsToggle,
  InboxList,
  NewTicketForm,
  OfflineBanner,
  ReplyComposer,
  StatusText,
  ThreadScroll,
  WorkspaceFrame,
  type InboxItem,
} from "./SupportWorkspaceClient";
import { MarkRepliesRead } from "./TicketForms";
import "./support-workspace.css";

type Props = {
  rows: SupportTicket[];
  selected: SupportTicket | null;
  requestedId: string | null;
  page: number;
  hasMore: boolean;
  unreadIds: string[];
  messages: { rows: SupportMessage[]; hasMore: boolean } | null;
  messagesPage: number;
  compose: boolean;
};

const STATUS_HINT: Record<TicketStatus, string> = {
  waiting_support: "Podrška je na potezu. Odgovor stiže u ovaj razgovor.",
  waiting_user: "Podrška čeka tvoj odgovor.",
  resolved: "Ovaj tiket je označen kao rešen.",
};

const TIPS = [
  { title: "Gde se desilo", text: "Na kojoj stranici i šta si tada radio." },
  { title: "Koraci", text: "Kako možemo da ponovimo problem." },
  { title: "Očekivano i stvarno", text: "Šta je trebalo da se desi, a šta se desilo." },
];

/** Consecutive messages from one sender, on one day and at most this far apart, share one header. */
const GROUP_GAP_MS = 10 * 60 * 1000;

function groupByDay(rows: SupportMessage[]) {
  const days: { date: string; groups: SupportMessage[][] }[] = [];
  for (const message of rows) {
    const day = days.at(-1);
    if (!day || !sameDay(day.date, message.created_at)) {
      days.push({ date: message.created_at, groups: [[message]] });
      continue;
    }
    const group = day.groups.at(-1)!;
    const last = group.at(-1)!;
    if (last.sender === message.sender && Date.parse(message.created_at) - Date.parse(last.created_at) <= GROUP_GAP_MS) group.push(message);
    else day.groups.push([message]);
  }
  return days;
}

function Tips() {
  return (
    <ol className="sw-tips">
      {TIPS.map((tip) => <li key={tip.title}><span><b>{tip.title}</b>{tip.text}</span></li>)}
    </ol>
  );
}

function FaqLink() {
  return (
    <Link href="/faq" className="sw-dt-link">
      <CircleHelp aria-hidden="true" />
      Česta pitanja
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}

function Time({ value, children }: { value: string; children: string }) {
  return <time dateTime={value} title={fullTime(value)}>{children}</time>;
}

export function SupportWorkspace({ rows, selected, requestedId, page, hasMore, unreadIds, messages, messagesPage, compose: wantsCompose }: Props) {
  const now = new Date();
  const compose = !selected && !requestedId && (wantsCompose || (page === 1 && rows.length === 0));
  const view = selected || requestedId || compose ? "thread" : "inbox";
  const inboxHref = supportHref({ page });
  const newHref = supportHref({ compose: true, page });
  const statusLabel = (ticket: SupportTicket) => ticket.status ? TICKET_STATUS_LABEL[ticket.status] : undefined;

  const items: InboxItem[] = rows.map((ticket) => ({
    id: ticket.id,
    href: supportHref({ id: ticket.id, page }),
    subject: ticket.subject,
    status: ticket.status,
    statusLabel: statusLabel(ticket),
    shortId: shortTicketId(ticket.id),
    time: compactTime(ticket.updated_at, now),
    timeTitle: fullTime(ticket.updated_at),
    updatedAt: ticket.updated_at,
    unread: unreadIds.includes(ticket.id),
    current: selected?.id === ticket.id,
  }));

  const back = (
    <Link href={inboxHref} className="sw-icon-btn sw-back" aria-label="Nazad na razgovore">
      <ChevronLeft aria-hidden="true" />
    </Link>
  );

  let thread: ReactNode;
  let details: ReactNode;
  let detailsLabel = "Pomoć";

  if (compose) {
    detailsLabel = "Šta da napišeš";
    thread = (
      <>
        <header className="sw-th-head">
          {rows.length || page > 1 ? back : null}
          <div className="sw-th-title"><h2 id="support-thread" tabIndex={-1}>Novi razgovor</h2></div>
        </header>
        <div className="sw-scroll">
          <NewTicketForm cancelHref={rows.length || page > 1 ? inboxHref : null} tips={<Tips />} />
        </div>
      </>
    );
    details = (
      <>
        <div className="sw-dt-head"><h2>Šta da napišeš</h2><DetailsClose /></div>
        <div className="sw-dt-sec"><Tips /></div>
        <div className="sw-dt-sec"><h3>Pre slanja</h3><FaqLink /></div>
      </>
    );
  } else if (selected) {
    const closed = selected.status === "resolved";
    const last = messages?.rows.at(-1);
    const unreadReplies = messages?.rows.filter((message) => message.sender === "support" && !message.read_at).map((message) => message.id) ?? [];
    detailsLabel = "Detalji tiketa";
    thread = (
      <>
        <header className="sw-th-head">
          {back}
          <div className="sw-th-title">
            <h2 id="support-thread" tabIndex={-1} title={selected.subject}>{selected.subject}</h2>
            <p className="sw-th-meta">
              <StatusText status={selected.status} label={statusLabel(selected)} />
              {selected.status ? <span className="sw-dot" aria-hidden="true" /> : null}
              <span>Foodrino podrška</span>
            </p>
          </div>
          <DetailsToggle />
        </header>
        {messages ? (
          <>
            <ThreadScroll ticketId={selected.id} page={messagesPage} lastId={last?.id ?? null} lastMine={last?.sender === "user"}>
              <div className="sw-inner" role="log" aria-live="polite" aria-relevant="additions" aria-labelledby="support-thread">
                {messages.hasMore || messagesPage > 1 ? (
                  <nav aria-label="Strane razgovora" className="sw-older">
                    {messages.hasMore ? <Link href={supportHref({ id: selected.id, page, messages: messagesPage + 1 })} className="sw-btn sw-btn-quiet">Starije poruke</Link> : null}
                    {messagesPage > 1 ? <Link href={supportHref({ id: selected.id, page, messages: messagesPage - 1 })} className="sw-btn sw-btn-quiet">Novije poruke</Link> : null}
                  </nav>
                ) : null}
                {groupByDay(messages.rows).map((day) => (
                  <div key={day.date} className="sw-day-block">
                    <div className="sw-day" role="separator"><span>{dayLabel(day.date, now)}</span></div>
                    {day.groups.map((group) => {
                      const support = group[0].sender === "support";
                      return (
                        <div key={group[0].id} className={support ? "sw-grp is-support" : "sw-grp is-me"}>
                          {support ? <span className="sw-av" aria-hidden="true">F</span> : null}
                          <div className="sw-grp-body">
                            <div className="sw-grp-meta">
                              <b>{support ? "Foodrino podrška" : "Ti"}</b>
                              <Time value={group[0].created_at}>{clockTime(group[0].created_at)}</Time>
                            </div>
                            {group.map((message) => (
                              <div
                                key={message.id}
                                id={`support-reply-${message.id}`}
                                data-support-reply={message.id}
                                className="sw-bub"
                                title={fullTime(message.created_at)}
                              >
                                {message.body}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                {!messages.rows.length ? <p className="sw-muted">U ovom razgovoru još nema poruka.</p> : null}
              </div>
            </ThreadScroll>
            <MarkRepliesRead ticketId={selected.id} messageIds={unreadReplies} />
            <footer className="sw-th-foot">
              {closed ? (
                <div className="sw-closed" role="status">
                  <CircleCheck aria-hidden="true" />
                  <div><b>Razgovor je završen</b><span>Ovaj tiket je označen kao rešen.</span></div>
                  <Link href={newHref} className="sw-btn sw-btn-quiet"><Plus aria-hidden="true" />Novi razgovor</Link>
                </div>
              ) : (
                <ReplyComposer
                  key={selected.id}
                  ticketId={selected.id}
                  latestHref={messagesPage > 1 ? supportHref({ id: selected.id, page }) : undefined}
                />
              )}
            </footer>
          </>
        ) : (
          <div className="sw-state" role="alert">
            <CircleAlert aria-hidden="true" />
            <h3>Razgovor nije učitan</h3>
            <p>Osveži stranicu i pokušaj ponovo.</p>
          </div>
        )}
      </>
    );
    details = (
      <>
        <div className="sw-dt-head"><h2>Detalji tiketa</h2><DetailsClose /></div>
        <div className="sw-dt-sec">
          <dl>
            {selected.status ? (
              <div>
                <dt>Status</dt>
                <dd><StatusText status={selected.status} label={statusLabel(selected)} /></dd>
                <p className="sw-dt-hint">{STATUS_HINT[selected.status]}</p>
              </div>
            ) : null}
            <div>
              <dt>Broj tiketa</dt>
              <dd><span className="sw-mono">{shortTicketId(selected.id)}</span><CopyTicketId value={shortTicketId(selected.id)} /></dd>
            </div>
            {selected.created_at ? (
              <div><dt>Otvoren</dt><dd><Time value={selected.created_at}>{fullTime(selected.created_at)}</Time></dd></div>
            ) : null}
            <div><dt>Poslednja aktivnost</dt><dd><Time value={selected.updated_at}>{fullTime(selected.updated_at)}</Time></dd></div>
          </dl>
        </div>
        <div className="sw-dt-sec"><h3>Pomoć</h3><FaqLink /></div>
      </>
    );
  } else {
    thread = requestedId ? (
      <>
        <header className="sw-th-head">{back}</header>
        <div className="sw-state">
          <CircleAlert aria-hidden="true" />
          <h2 id="support-thread" tabIndex={-1}>Tiket nije dostupan</h2>
          <p>Ovaj razgovor ne postoji ili nemaš pristup njemu. Izaberi drugi razgovor ili otvori novi.</p>
          <div className="sw-row"><Link href={newHref} className="sw-btn sw-btn-primary"><Plus aria-hidden="true" />Novi razgovor</Link></div>
        </div>
      </>
    ) : (
      <div className="sw-state">
        <Inbox aria-hidden="true" />
        <h2 id="support-thread">Izaberi razgovor</h2>
        <p>Otvori tiket sa leve strane da vidiš odgovore podrške, ili započni novi razgovor.</p>
        <div className="sw-row">
          <Link href={newHref} className="sw-btn sw-btn-primary"><Plus aria-hidden="true" />Novi razgovor</Link>
          <Link href="/faq" className="sw-btn sw-btn-quiet">Česta pitanja</Link>
        </div>
      </div>
    );
    details = (
      <>
        <div className="sw-dt-head"><h2>Pomoć</h2><DetailsClose /></div>
        <div className="sw-dt-sec"><FaqLink /></div>
      </>
    );
  }

  return (
    <WorkspaceFrame view={view} viewKey={compose ? "compose" : selected?.id ?? requestedId ?? "inbox"}>
      <header className="sw-top">
        <h1>Podrška</h1>
        <span className="sw-sep" aria-hidden="true" />
        <p>Razgovori sa Foodrino timom</p>
        <Link href="/faq" className="sw-btn sw-btn-ghost"><CircleHelp aria-hidden="true" />Česta pitanja</Link>
      </header>
      <OfflineBanner />
      <div className="sw-body">
        <section className="sw-inbox" aria-labelledby="sw-inbox-h">
          <div className="sw-inbox-head">
            <h2 id="sw-inbox-h">Razgovori</h2>
            {page === 1 && !hasMore && rows.length ? <span className="sw-count">{rows.length}</span> : null}
            <Link href={newHref} className="sw-btn sw-btn-primary" aria-current={compose ? "page" : undefined}>
              <Plus aria-hidden="true" />Novi tiket
            </Link>
          </div>
          {rows.length ? <InboxList items={items} paged={page > 1 || hasMore} /> : (
            <div className="sw-list-empty">
              <b>{page > 1 ? "Na ovoj strani nema razgovora" : "Još nema razgovora"}</b>
              <span>{page > 1 ? "Vrati se na prethodnu stranu." : "Kada pošalješ tiket, ovde pratiš status i odgovore podrške."}</span>
            </div>
          )}
          {page > 1 || hasMore ? (
            <nav aria-label="Strane tiketa" className="sw-pager">
              {page > 1 ? <Link href={supportHref({ id: requestedId, page: page - 1 })}><ChevronLeft aria-hidden="true" />Prethodna</Link> : <span />}
              {hasMore ? <Link href={supportHref({ id: requestedId, page: page + 1 })}>Sledeća<ChevronRight aria-hidden="true" /></Link> : null}
            </nav>
          ) : null}
        </section>
        <section className="sw-thread" aria-labelledby="support-thread">{thread}</section>
        <DetailsPanel label={detailsLabel}>{details}</DetailsPanel>
      </div>
    </WorkspaceFrame>
  );
}
