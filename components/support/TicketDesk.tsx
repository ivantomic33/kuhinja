import Link from "next/link";
import { ChevronLeft, ChevronRight, Headset, Inbox, Lightbulb, Lock, MessageSquareText, Plus, User } from "lucide-react";
import { formatDateTime } from "@/lib/admin/format";
import { ADMIN_TICKETS_PATH, SUPPORT_PATH, TICKET_STATUS_LABEL, type StaffSupportTicket, type SupportMessage, type SupportTicket, type TicketStatus } from "@/lib/support/tickets";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/Bubble";
import { HoverCard } from "@/components/ui/HoverCard";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/Message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@/components/ui/MessageScroller";
import { MarkRepliesRead, ResolveTicket, TicketForm, type ReplyTemplate } from "./TicketForms";
import "./support.css";

type Props = {
  staff?: boolean;
  rows: (SupportTicket | StaffSupportTicket)[];
  selected: SupportTicket | StaffSupportTicket | null;
  requestedId: string | null;
  page: number;
  hasMore: boolean;
  messages: { rows: SupportMessage[]; hasMore: boolean } | null;
  messagesPage: number;
  unreadIds?: string[];
  /** Staff only: assignee and tags per ticket id, shown in the list. */
  staffMeta?: Record<string, { assignee: string | null; tags: string[]; notes: number }>;
  templates?: ReplyTemplate[];
  /** Staff only: internal tools rendered under the composer. */
  staffPanel?: ReactNode;
  /** User side: the signed-in user's profile photo for their own messages. */
  userPhoto?: string | null;
};

const TAG_LABEL: Record<string, string> = { naplata: "Naplata", greska: "Greška", pitanje: "Pitanje" };

const TIPS = [
  "Na kojoj stranici se problem desio i šta si tada radio.",
  "Korake kojima možemo da ponovimo problem.",
  "Šta si očekivao da se desi, a šta se zaista desilo.",
];

function senderLabel(ticket: SupportTicket | StaffSupportTicket): string | null {
  if (!("sender_name" in ticket)) return null;
  const name = ticket.sender_name || ticket.sender_email || "Korisnik";
  return ticket.sender_name && ticket.sender_email ? `${name} · ${ticket.sender_email}` : name;
}

/** Consecutive messages from one sender, at most this far apart, share one avatar and header. */
const GROUP_GAP_MS = 10 * 60 * 1000;

function groupMessages(rows: SupportMessage[]): SupportMessage[][] {
  const groups: SupportMessage[][] = [];
  for (const message of rows) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && last.sender === message.sender
      && Date.parse(message.created_at) - Date.parse(last.created_at) <= GROUP_GAP_MS) group.push(message);
    else groups.push([message]);
  }
  return groups;
}

function initials(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toLocaleUpperCase("sr") || "?";
}

/** Staff: sender name links to the account search, with a hover preview of who wrote in. */
function SenderLink({ ticket, label }: { ticket: StaffSupportTicket; label: string }) {
  const name = ticket.sender_name || ticket.sender_email || "Korisnik";
  const query = ticket.sender_email || ticket.sender_name;
  if (!query) return <span className="min-w-0 break-words">{label}</span>;
  return (
    <HoverCard
      content={
        <div className="sp-sender-card">
          <Avatar size="lg" aria-hidden="true"><AvatarFallback>{initials(name)}</AvatarFallback></Avatar>
          <div className="min-w-0">
            <b>{name}</b>
            {ticket.sender_email ? <span>{ticket.sender_email}</span> : null}
            <small>Poslednja aktivnost {formatDateTime(ticket.updated_at)}</small>
          </div>
        </div>
      }
    >
      <Link href={`/admin/korisnici?q=${encodeURIComponent(query)}`} prefetch={false} className="sp-sender-link">
        {label}
      </Link>
    </HoverCard>
  );
}

function StatusPill({ status }: { status: TicketStatus }) {
  return <span className="sp-status" data-status={status}>{TICKET_STATUS_LABEL[status]}</span>;
}

export function TicketDesk({
  staff = false, rows, selected, requestedId, page, hasMore, messages, messagesPage, unreadIds = [], staffMeta, templates, staffPanel, userPhoto,
}: Props) {
  const base = staff ? ADMIN_TICKETS_PATH : SUPPORT_PATH;
  function href(id: string | null, listPage = page, threadPage = 1) {
    const query = new URLSearchParams();
    if (id) query.set("tiket", id);
    if (listPage > 1) query.set("strana", String(listPage));
    if (threadPage > 1) query.set("poruke", String(threadPage));
    return query.size ? `${base}?${query}` : base;
  }
  const selectedSender = selected ? senderLabel(selected) : null;

  return (
    <div className="sp-desk">
      <section aria-labelledby="support-inbox" className="sp-panel sp-inbox">
        <div className="sp-panel-head">
          <h2 id="support-inbox">{staff ? "Primljeni tiketi" : "Moji tiketi"}</h2>
          {!staff && selected ? (
            <Link href={href(null)} className="sp-btn is-accent focus-ring">
              <Plus aria-hidden="true" />
              Novi tiket
            </Link>
          ) : null}
        </div>
        {rows.length ? (
          <ul className="sp-list">
            {rows.map((ticket) => {
              const sender = senderLabel(ticket);
              const meta = staff ? staffMeta?.[ticket.id] : undefined;
              return (
                <li key={ticket.id}>
                  <Link
                    href={`${href(ticket.id)}#support-thread`}
                    prefetch={false}
                    aria-current={selected?.id === ticket.id ? "page" : undefined}
                    className="sp-item focus-ring"
                  >
                    <span className="sp-item-ic" aria-hidden="true"><MessageSquareText /></span>
                    <span className="sp-item-top">
                      <span className="sp-item-subject">{ticket.subject}</span>
                      <time dateTime={ticket.updated_at}>{formatDateTime(ticket.updated_at)}</time>
                    </span>
                    {sender ? <span className="sp-item-sub">{sender}</span> : null}
                    {"problem_preview" in ticket && ticket.problem_preview ? (
                      <span className="sp-item-preview">{ticket.problem_preview}</span>
                    ) : null}
                    {ticket.status || unreadIds.includes(ticket.id) ? (
                      <span className="sp-item-meta">
                        {ticket.status ? <StatusPill status={ticket.status} /> : null}
                        {unreadIds.includes(ticket.id) ? <span className="sp-unread">Nova poruka od Support</span> : null}
                        {meta?.tags.map((tag) => <span key={tag} className={`tag-pill ${tag}`}>{TAG_LABEL[tag] ?? tag}</span>)}
                        {meta?.assignee ? <span className="sp-item-sub">→ {meta.assignee}</span> : null}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="sp-empty">
            <span className="sp-empty-ic" aria-hidden="true"><Inbox /></span>
            <b>{page > 1 ? "Na ovoj strani nema tiketa." : "Još nema tiketa."}</b>
            {!staff && page <= 1 ? <p>Kada pošalješ tiket, ovde pratiš status i odgovore.</p> : null}
          </div>
        )}
        {page > 1 || hasMore ? (
          <nav aria-label="Strane tiketa" className="sp-pager">
            {page > 1 ? <Link href={href(requestedId, page - 1, messagesPage)} className="sp-link focus-ring"><ChevronLeft aria-hidden="true" />Prethodna</Link> : null}
            {hasMore ? <Link href={href(requestedId, page + 1, messagesPage)} className="sp-link focus-ring">Sledeća<ChevronRight aria-hidden="true" /></Link> : null}
          </nav>
        ) : null}
      </section>

      <section aria-labelledby="support-thread" className="sp-panel">
        {selected ? (
          <>
            <div className="sp-panel-head sp-thread-head">
              <span className="sp-thread-ic" aria-hidden="true">{staff ? <User /> : <Headset />}</span>
              <div className="sp-thread-info">
                <h2 id="support-thread" tabIndex={-1} className="sp-thread-title">{selected.subject}</h2>
                {!staff || selected.status || selectedSender ? (
                  <div className="sp-thread-meta">
                    {!staff ? <span>Foodrino podrška</span> : null}
                    {selected.status ? <StatusPill status={selected.status} /> : null}
                    {selectedSender ? (
                      staff && "sender_name" in selected
                        ? <SenderLink ticket={selected} label={selectedSender} />
                        : <span className="min-w-0 break-words">{selectedSender}</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {staff && selected.status && selected.status !== "resolved" ? <ResolveTicket key={selected.id} ticketId={selected.id} /> : null}
            </div>
            {messages ? (
              <>
                <div className="sp-panel-body">
                  {messages.hasMore || messagesPage > 1 ? (
                    <nav aria-label="Strane razgovora" className="flex flex-wrap justify-center gap-2">
                      {messages.hasMore ? <Link href={`${href(selected.id, page, messagesPage + 1)}#support-thread`} className="sp-link focus-ring">Starije poruke</Link> : null}
                      {messagesPage > 1 ? <Link href={`${href(selected.id, page, messagesPage - 1)}#support-thread`} className="sp-link focus-ring">Novije poruke</Link> : null}
                    </nav>
                  ) : null}
                  <MessageScroller className="sp-scroller">
                    <MessageScrollerViewport aria-label="Razgovor">
                      <MessageScrollerContent className="sp-msgs">
                    {groupMessages(messages.rows).map((group) => {
                      const first = group[0];
                      const fromSupport = first.sender === "support";
                      const mine = staff ? fromSupport : !fromSupport;
                      const align = mine ? "end" : "start";
                      return (
                        <MessageScrollerItem key={first.id} messageId={first.id}>
                        <Message align={align} className={`sp-msg${mine ? " is-mine" : ""}${fromSupport ? " is-support" : ""}`}>
                          <MessageAvatar>
                            <Avatar className="sp-avatar" aria-hidden="true">
                              {!staff && !fromSupport && userPhoto ? <AvatarImage src={userPhoto} width={32} height={32} decoding="async" /> : null}
                              <AvatarFallback>{fromSupport ? <Headset /> : <User />}</AvatarFallback>
                            </Avatar>
                          </MessageAvatar>
                          <MessageContent>
                            <MessageHeader>
                              <strong>{fromSupport ? "Support" : staff ? "Korisnik" : "Ti"}</strong>
                              <time dateTime={first.created_at}>{formatDateTime(first.created_at)}</time>
                            </MessageHeader>
                            <BubbleGroup>
                              {group.map((message) => (
                                <Bubble
                                  key={message.id}
                                  id={`support-reply-${message.id}`}
                                  data-support-reply={message.id}
                                  align={align}
                                  variant={mine ? "default" : "muted"}
                                  title={formatDateTime(message.created_at)}
                                >
                                  <BubbleContent className="sp-bubble-text">{message.body}</BubbleContent>
                                </Bubble>
                              ))}
                            </BubbleGroup>
                          </MessageContent>
                        </Message>
                        </MessageScrollerItem>
                      );
                    })}
                      </MessageScrollerContent>
                    </MessageScrollerViewport>
                    <MessageScrollerButton />
                  </MessageScroller>
                </div>
                {!staff ? <MarkRepliesRead ticketId={selected.id} messageIds={messages.rows.filter((message) => message.sender === "support" && !message.read_at).map((message) => message.id)} /> : null}
                <div className="sp-composer">
                  {!staff && selected.status === "resolved" ? (
                    <div role="status" className="sp-locked">
                      <span className="sp-locked-ic" aria-hidden="true"><Lock /></span>
                      <div className="min-w-0">
                        <b>Razgovor je zatvoren</b>
                        <p>Podrška je označila problem kao rešen, pa ovde više ne možeš da pišeš.</p>
                      </div>
                      <Link href={href(null)} className="sp-btn is-accent focus-ring">
                        <Plus aria-hidden="true" />
                        Novi tiket
                      </Link>
                    </div>
                  ) : (
                    <TicketForm key={selected.id} ticketId={selected.id} staff={staff} templates={staff ? templates : undefined} latestHref={messagesPage > 1 ? `${href(selected.id)}#support-thread` : undefined} />
                  )}
                  {staff ? staffPanel : null}
                </div>
              </>
            ) : <p role="alert" className="sp-panel-body text-sm text-danger-text">Razgovor nije učitan. Osveži stranicu i pokušaj ponovo.</p>}
          </>
        ) : requestedId ? (
          <div className="sp-empty">
            <span className="sp-empty-ic" aria-hidden="true"><Inbox /></span>
            <h2 id="support-thread" className="text-ui-md font-semibold">Tiket nije dostupan.</h2>
          </div>
        ) : staff ? (
          <div className="sp-empty">
            <span className="sp-empty-ic" aria-hidden="true"><MessageSquareText /></span>
            <h2 id="support-thread" className="text-ui-md font-semibold">Izaberi tiket za pregled razgovora</h2>
          </div>
        ) : (
          <>
            <div className="sp-panel-head">
              <h2 id="support-thread">Novi tiket</h2>
            </div>
            <div className="sp-panel-body sp-new">
              <TicketForm />
              <aside className="sp-tips" aria-labelledby="support-tips">
                <h3 id="support-tips"><Lightbulb aria-hidden="true" />Šta da napišeš</h3>
                <ol>
                  {TIPS.map((tip) => <li key={tip}>{tip}</li>)}
                </ol>
              </aside>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
