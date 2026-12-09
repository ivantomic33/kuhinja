"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowDown, CircleAlert, Clock, Copy, PanelRight, Search, SendHorizontal, WifiOff, X } from "lucide-react";
import { createSupportTicket, sendUserTicketReply } from "@/lib/support/actions";
import { MESSAGE_LIMIT, SUBJECT_LIMIT, SUPPORT_PATH, type TicketStatus } from "@/lib/support/tickets";

const NETWORK_ERROR = "Slanje nije potvrđeno. Proveri vezu i pokušaj ponovo.";
const WIDE = "(min-width: 1280px)";
// Set when a ticket is opened from the inbox; the thread pane may mount fresh (phones), so it cannot rely on its previous ticket.
let focusThreadNext = false;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Frame: details panel state (column at ≥1280 px, drawer below) ---------- */

type Details = "auto" | "on" | "off";
const DetailsCtx = createContext<{ open: boolean; toggle: () => void; close: () => void } | null>(null);

function useWide() {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(WIDE);
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

export function WorkspaceFrame({ view, viewKey, children }: { view: "inbox" | "thread"; viewKey: string; children: ReactNode }) {
  const wide = useWide();
  const [details, setDetails] = useState<Details>("auto");
  const [ready, setReady] = useState(false);
  const open = details === "on" || (details === "auto" && wide);
  const drawer = open && !wide;
  const rootRef = useRef<HTMLDivElement>(null);

  // A new ticket / view starts with the drawer closed; the wide column keeps the user's choice.
  useEffect(() => {
    if (!window.matchMedia(WIDE).matches) setDetails("auto");
  }, [viewKey]);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const focus = (selector: string) => rootRef.current?.querySelector<HTMLElement>(selector)?.focus();
  const close = useCallback(() => {
    setDetails("off");
    if (!window.matchMedia(WIDE).matches) requestAnimationFrame(() => focus("[data-details-toggle]"));
  }, []);
  const toggle = useCallback(() => {
    const isWide = window.matchMedia(WIDE).matches;
    setDetails((current) => {
      const isOpen = current === "on" || (current === "auto" && isWide);
      return isOpen ? "off" : "on";
    });
  }, []);
  useEffect(() => {
    if (drawer) requestAnimationFrame(() => focus("[data-details-close]"));
  }, [drawer]);

  return (
    <DetailsCtx.Provider value={{ open, toggle, close }}>
      <div
        ref={rootRef}
        className={ready ? "sw is-ready" : "sw"}
        data-view={view}
        data-details={open ? "on" : "off"}
        onKeyDown={(event) => {
          if (event.key === "Escape" && drawer) {
            event.stopPropagation();
            close();
          }
        }}
      >
        {children}
        {drawer ? <div className="sw-scrim" aria-hidden="true" onClick={close} /> : null}
      </div>
    </DetailsCtx.Provider>
  );
}

function useDetails() {
  const ctx = useContext(DetailsCtx);
  if (!ctx) throw new Error("Details controls must be inside <WorkspaceFrame>");
  return ctx;
}

export function DetailsPanel({ label, children }: { label: string; children: ReactNode }) {
  const { open } = useDetails();
  const wide = useWide();
  const drawer = open && !wide;
  return (
    <aside
      id="sw-details"
      className="sw-details"
      aria-label={label}
      role={drawer ? "dialog" : undefined}
      aria-modal={drawer ? true : undefined}
    >
      <div className="sw-dt">{children}</div>
    </aside>
  );
}

export function DetailsToggle() {
  const { open, toggle } = useDetails();
  return (
    <button
      type="button"
      className="sw-icon-btn"
      data-details-toggle
      aria-controls="sw-details"
      aria-expanded={open}
      aria-label="Detalji tiketa"
      title="Detalji tiketa"
      onClick={toggle}
    >
      <PanelRight aria-hidden="true" />
    </button>
  );
}

export function DetailsClose() {
  const { close } = useDetails();
  return (
    <button type="button" className="sw-icon-btn" data-details-close aria-label="Zatvori detalje" onClick={close}>
      <X aria-hidden="true" />
    </button>
  );
}

/* ---------- Offline notice ---------- */

export function OfflineBanner() {
  const online = useSyncExternalStore(
    (notify) => {
      window.addEventListener("online", notify);
      window.addEventListener("offline", notify);
      return () => {
        window.removeEventListener("online", notify);
        window.removeEventListener("offline", notify);
      };
    },
    () => navigator.onLine,
    () => true,
  );
  return (
    <div role="status" className="sw-banner" hidden={online}>
      {online ? null : <><WifiOff aria-hidden="true" />Veza je prekinuta. Poruke ne mogu da se pošalju dok se veza ne vrati.</>}
    </div>
  );
}

/* ---------- Inbox ---------- */

export type InboxItem = {
  id: string;
  href: string;
  subject: string;
  status?: TicketStatus;
  statusLabel?: string;
  shortId: string;
  time: string;
  timeTitle: string;
  updatedAt: string;
  unread: boolean;
  current: boolean;
};

type Filter = "all" | "open" | "resolved";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Svi" },
  { id: "open", label: "Otvoreni" },
  { id: "resolved", label: "Rešeni" },
];

export function StatusText({ status, label }: { status?: TicketStatus; label?: string }) {
  if (!status || !label) return null;
  return <span className="sw-st" data-status={status}>{label}</span>;
}

export function InboxList({ items, paged }: { items: InboxItem[]; paged: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const listRef = useRef<HTMLUListElement>(null);
  const needle = query.trim().toLocaleLowerCase("sr");
  const shown = items.filter((item) =>
    (filter === "all" || (filter === "resolved") === (item.status === "resolved"))
    && (!needle || item.subject.toLocaleLowerCase("sr").includes(needle)));

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = [...(listRef.current?.querySelectorAll<HTMLAnchorElement>("a.sw-item") ?? [])];
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (index < 0) return;
    event.preventDefault();
    links[Math.max(0, Math.min(links.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
  }

  return (
    <>
      <div className="sw-tools">
        <label className="sw-search">
          <span className="sr-only">Pretraži razgovore</span>
          <Search aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={paged ? "Pretraži na ovoj strani" : "Pretraži po naslovu"}
            autoComplete="off"
          />
        </label>
        <div className="sw-seg" role="group" aria-label="Filtriraj po statusu">
          {FILTERS.map((option) => (
            <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {shown.length ? (
        <ul ref={listRef} className="sw-list" aria-labelledby="sw-inbox-h" onKeyDown={onKeyDown}>
          {shown.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                prefetch={false}
                className={item.unread ? "sw-item is-unread" : "sw-item"}
                aria-current={item.current ? "page" : undefined}
                onClick={() => { focusThreadNext = true; }}
              >
                <span className="sw-item-row">
                  <span className="sw-item-subject" title={item.subject}>{item.subject}</span>
                  <time dateTime={item.updatedAt} title={item.timeTitle}>{item.time}</time>
                </span>
                <span className="sw-item-row sw-item-meta">
                  <StatusText status={item.status} label={item.statusLabel} />
                  <span className="sw-mono">{item.shortId}</span>
                  {item.unread ? <span className="sw-unread">Novo<span className="sr-only"> — nepročitan odgovor podrške</span></span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="sw-list-empty" role="status">
          <b>Nema rezultata</b>
          <span>{needle ? `Nijedan razgovor ne odgovara pretrazi „${query.trim()}“.` : "Nijedan razgovor nema ovaj status."}</span>
          <button type="button" className="sw-btn sw-btn-quiet" onClick={() => { setQuery(""); setFilter("all"); }}>
            Poništi filtere
          </button>
        </div>
      )}
    </>
  );
}

/* ---------- Conversation scroll ---------- */

const NEAR_END = 120;

export function ThreadScroll({ ticketId, page, lastId, lastMine, children }: {
  ticketId: string; page: number; lastId: string | null; lastMine: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const nearEnd = useRef(true);
  const shownTicket = useRef<string | null>(null);
  const shownLast = useRef<string | null>(null);
  const [showJump, setShowJump] = useState(false);

  const toEnd = useCallback((smooth: boolean) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  }, []);

  // New ticket or message page: open at the newest message.
  useLayoutEffect(() => {
    toEnd(false);
    nearEnd.current = true;
    setShowJump(false);
  }, [ticketId, page, toEnd]);

  // Switching tickets from the inbox moves focus to the conversation heading (the inbox is hidden on phones).
  useEffect(() => {
    const previous = shownTicket.current;
    shownTicket.current = ticketId;
    const fromInbox = focusThreadNext;
    focusThreadNext = false;
    if (previous === ticketId || (!previous && !fromInbox)) return;
    const active = document.activeElement;
    if (fromInbox || !active || active === document.body || active.closest(".sw-inbox")) {
      document.getElementById("support-thread")?.focus({ preventScroll: true });
    }
  }, [ticketId]);

  // A refresh that brings a new message follows it only if the reader was at the end (or sent it).
  useLayoutEffect(() => {
    const previous = shownLast.current;
    shownLast.current = lastId;
    if (previous && lastId && previous !== lastId && (nearEnd.current || lastMine)) toEnd(true);
  }, [lastId, lastMine, toEnd]);

  return (
    <div
      ref={ref}
      className="sw-scroll"
      tabIndex={0}
      aria-label="Istorija razgovora"
      onScroll={(event) => {
        const el = event.currentTarget;
        const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
        nearEnd.current = distance < NEAR_END;
        setShowJump(distance > 320);
      }}
    >
      {children}
      <button type="button" className="sw-jump" hidden={!showJump} onClick={() => toEnd(true)}>
        <ArrowDown aria-hidden="true" />
        Najnovije poruke
      </button>
    </div>
  );
}

/* ---------- Composer (reply) ---------- */

function useAutoGrow(value: string, max = 200) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, [value, max]);
  return ref;
}

function FormError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="sw-err">
      {message ? <><CircleAlert aria-hidden="true" />{message}</> : null}
    </p>
  );
}

export function ReplyComposer({ ticketId, latestHref }: { ticketId: string; latestHref?: string }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const ref = useAutoGrow(value);
  const left = MESSAGE_LIMIT - value.length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const body = value;
    if (!body.trim()) {
      setProblem("Unesi poruku.");
      ref.current?.focus();
      return;
    }
    setProblem("");
    startTransition(async () => {
      try {
        const result = await sendUserTicketReply({ ticketId, body });
        if ("error" in result) {
          setProblem(result.error.message);
          return;
        }
        setValue("");
        if (latestHref) router.replace(latestHref);
        router.refresh();
      } catch {
        setProblem(NETWORK_ERROR);
      } finally {
        ref.current?.focus();
      }
    });
  }

  return (
    <form className="sw-cmp" onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor="sw-reply">Napiši poruku</label>
      <div className="sw-cmp-box">
        <textarea
          ref={ref}
          id="sw-reply"
          name="body"
          rows={1}
          value={value}
          readOnly={pending}
          maxLength={MESSAGE_LIMIT}
          placeholder="Napiši poruku podršci…"
          aria-describedby="sw-reply-hint sw-reply-err"
          aria-invalid={problem === "Unesi poruku." || undefined}
          onChange={(event) => {
            setValue(event.target.value);
            if (problem) setProblem("");
          }}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter adds a new line; IME composition never sends.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="sw-cmp-bar">
          <span className="sw-cmp-hint" id="sw-reply-hint"><kbd>Enter</kbd> šalje · <kbd>Shift</kbd> + <kbd>Enter</kbd> novi red</span>
          {left < 500 ? <span className={left < 100 ? "sw-count is-low" : "sw-count"}>Još {left} znakova</span> : null}
          <button type="submit" className="sw-btn sw-btn-primary" disabled={pending}>
            {pending ? "Šaljem…" : <>Pošalji<SendHorizontal aria-hidden="true" /></>}
          </button>
        </div>
      </div>
      <FormError id="sw-reply-err" message={problem} />
    </form>
  );
}

/* ---------- New ticket ---------- */

export function NewTicketForm({ cancelHref, tips }: { cancelHref: string | null; tips: ReactNode }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ subject?: string; body?: string }>({});
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const errors = {
      subject: subject.trim() ? undefined : "Unesi naslov.",
      body: body.trim() ? undefined : "Opiši problem.",
    };
    setFieldErrors(errors);
    if (errors.subject || errors.body) {
      (errors.subject ? subjectRef : bodyRef).current?.focus();
      return;
    }
    setProblem("");
    startTransition(async () => {
      try {
        const result = await createSupportTicket({ subject, body });
        if ("error" in result) {
          setProblem(result.error.message);
          return;
        }
        setSubject("");
        setBody("");
        router.push(`${SUPPORT_PATH}?tiket=${result.data.id}`);
        router.refresh();
      } catch {
        setProblem(NETWORK_ERROR);
      }
    });
  }

  return (
    <form className="sw-nt" onSubmit={submit} noValidate>
      <div className="sw-nt-intro">
        <h3>Kako možemo da ti pomognemo?</h3>
        <p>Opiši problem, a odgovor podrške stiže ovde, u razgovor.</p>
      </div>
      <div className="sw-field">
        <label htmlFor="sw-nt-subject">Naslov</label>
        <input
          ref={subjectRef}
          id="sw-nt-subject"
          name="subject"
          value={subject}
          readOnly={pending}
          maxLength={SUBJECT_LIMIT}
          placeholder="Ukratko opiši problem"
          autoComplete="off"
          aria-invalid={fieldErrors.subject ? true : undefined}
          aria-describedby="sw-nt-subject-err sw-nt-subject-count"
          onChange={(event) => {
            setSubject(event.target.value);
            if (fieldErrors.subject) setFieldErrors((current) => ({ ...current, subject: undefined }));
          }}
        />
        <div className="sw-field-foot">
          <span className="sw-field-err" id="sw-nt-subject-err">{fieldErrors.subject}</span>
          <span className="sw-count" id="sw-nt-subject-count">{subject.length}/{SUBJECT_LIMIT}</span>
        </div>
      </div>
      <div className="sw-field">
        <label htmlFor="sw-nt-body">Opis</label>
        <textarea
          ref={bodyRef}
          id="sw-nt-body"
          name="body"
          value={body}
          readOnly={pending}
          maxLength={MESSAGE_LIMIT}
          placeholder="Reci nam šta se dogodilo"
          aria-invalid={fieldErrors.body ? true : undefined}
          aria-describedby="sw-nt-body-err"
          onChange={(event) => {
            setBody(event.target.value);
            if (fieldErrors.body) setFieldErrors((current) => ({ ...current, body: undefined }));
          }}
        />
        <div className="sw-field-foot">
          <span className="sw-field-err" id="sw-nt-body-err">{fieldErrors.body}</span>
          {MESSAGE_LIMIT - body.length < 500 ? <span className="sw-count">Još {MESSAGE_LIMIT - body.length} znakova</span> : null}
        </div>
      </div>
      <details className="sw-nt-guide">
        <summary>Šta da napišeš</summary>
        {tips}
      </details>
      <div className="sw-nt-foot">
        <p className="sw-nt-limit"><Clock aria-hidden="true" />Najviše 5 novih tiketa u 2 sata.</p>
        {cancelHref ? <Link href={cancelHref} className="sw-btn sw-btn-ghost">Otkaži</Link> : null}
        <button type="submit" className="sw-btn sw-btn-primary" disabled={pending}>
          {pending ? "Šaljem…" : "Pošalji tiket"}
        </button>
      </div>
      <FormError id="sw-nt-err" message={problem} />
    </form>
  );
}

/* ---------- Copy ticket reference ---------- */

export function CopyTicketId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);
  return (
    <>
      <button
        type="button"
        className="sw-icon-btn is-small"
        aria-label="Kopiraj broj tiketa"
        title="Kopiraj broj tiketa"
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true), () => {});
        }}
      >
        <Copy aria-hidden="true" />
      </button>
      <span className="sw-copied" aria-live="polite">{copied ? "Kopirano" : ""}</span>
    </>
  );
}
