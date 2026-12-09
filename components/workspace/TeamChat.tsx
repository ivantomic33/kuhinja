"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";
import { Bubble, BubbleContent } from "@/components/ui/Bubble";
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageHeader } from "@/components/ui/Message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@/components/ui/MessageScroller";
import { initialsFrom } from "@/components/layout/shell-types";
import { pluralSr } from "@/lib/i18n/plural";
import { teamChatSr as t } from "@/lib/i18n/team-chat";
import { sendTeamMessageAction } from "@/lib/workspace/team-chat-actions";
import {
  layoutMessages,
  mergeMessages,
  TEAM_CHAT_PAGE,
  TEAM_MESSAGE_MAX,
  toTeamMessage,
  type TeamMessage,
} from "@/lib/workspace/team-chat";
import "./team-chat.css";

type Member = { userId: string; fullName: string; email: string; avatarUrl?: string | null };

/** Profile photo, or initials until it loads / when there is none. */
function Face({ name, src }: { name: string; src?: string | null }) {
  return (
    <Avatar key={src ?? "none"} className="tchat-face">
      {src ? <AvatarImage src={src} width={44} height={44} decoding="async" /> : null}
      <AvatarFallback className="tchat-face-initials">{initialsFrom(name)}</AvatarFallback>
    </Avatar>
  );
}

let channelSeq = 0;
const timeFmt = new Intl.DateTimeFormat("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("sr-Latn-RS", { weekday: "short", day: "numeric", month: "short" });

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t.today;
  if (d.toDateString() === yesterday.toDateString()) return t.yesterday;
  return dayFmt.format(d);
}

/** iMessage-style group chat for the whole workspace: live via Realtime, sent through a server action. */
export function TeamChat({ workspaceId, workspaceName, currentUserId, members, memberCount, initialMessages, unavailable }: {
  workspaceId: string;
  workspaceName: string;
  currentUserId: string;
  members: Member[];
  /** Seat count from the plan check; the member list RPC can come back short. */
  memberCount: number;
  initialMessages: TeamMessage[];
  unavailable: boolean;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [pending, setPending] = useState<TeamMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const names = useMemo(() => new Map(members.map((m) => [m.userId, m.fullName || m.email])), [members]);
  const photos = useMemo(() => new Map(members.map((m) => [m.userId, m.avatarUrl ?? null])), [members]);
  const rows = useMemo(() => layoutMessages(mergeMessages(messages, pending)), [messages, pending]);
  const lastOwnId = useMemo(() => [...messages].reverse().find((m) => m.userId === currentUserId)?.id, [messages, currentUserId]);

  // Live updates; on (re)subscribe and when the tab comes back, refetch the tail to fill any gap.
  useEffect(() => {
    if (unavailable) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (!active) return;
      const supabase = createClient();
      const catchUp = async () => {
        const { data } = await supabase
          .from("team_messages")
          .select("id, user_id, body, created_at")
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(TEAM_CHAT_PAGE);
        if (active && data) setMessages((list) => mergeMessages(list, data.map(toTeamMessage)));
      };
      const channel = supabase
        .channel(`team-chat:${workspaceId}:${++channelSeq}`)
        .on(
          "postgres_changes",
          { schema: "public", table: "team_messages", event: "INSERT", filter: `workspace_id=eq.${workspaceId}` },
          (payload) => {
            const row = payload.new as { id: string; user_id: string; body: string; created_at: string };
            setMessages((list) => mergeMessages(list, [toTeamMessage(row)]));
          },
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void catchUp();
        });
      const onVisible = () => { if (!document.hidden) void catchUp(); };
      document.addEventListener("visibilitychange", onVisible);
      cleanup = () => {
        document.removeEventListener("visibilitychange", onVisible);
        void supabase.removeChannel(channel);
      };
    }).catch(() => {});
    return () => {
      active = false;
      cleanup?.();
    };
  }, [workspaceId, unavailable]);

  function resize() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body || unavailable) return;
    const temp: TeamMessage = { id: `tmp-${Date.now()}`, userId: currentUserId, body, createdAt: new Date().toISOString() };
    setPending((list) => [...list, temp]);
    setText("");
    setError("");
    requestAnimationFrame(resize);
    const result = await sendTeamMessageAction({ workspaceId, body });
    setPending((list) => list.filter((m) => m.id !== temp.id));
    if ("error" in result) {
      // Keep what they typed: put it back instead of losing it.
      setText((current) => current || body);
      setError(result.error.code === "VALIDATION_ERROR" ? result.error.message : t.sendError);
      requestAnimationFrame(resize);
      return;
    }
    setMessages((list) => mergeMessages(list, [result.data]));
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.repeat) return;
    void send();
  }

  const shown = members.filter((m) => m.userId !== currentUserId).slice(0, 3);
  const count = Math.max(memberCount, members.length);
  const title = workspaceName || t.title;

  return (
    <div className="tchat-phone">
    <section className="tchat" aria-labelledby="tchat-title">
      <span className="tchat-island" aria-hidden="true" />
      <header className="tchat-head">
        <div className="tchat-faces" aria-hidden="true">
          {shown.length > 0
            ? shown.map((m) => <Face key={m.userId} name={m.fullName || m.email} src={m.avatarUrl} />)
            : <Face name={title} />}
        </div>
        <h2 id="tchat-title" className="tchat-title">{title}</h2>
        <p className="tchat-sub">
          {count} {pluralSr(count, ...t.members)}
        </p>
      </header>

      <MessageScroller className="tchat-scroller">
        <MessageScrollerViewport className="tchat-viewport" aria-label={t.log}>
          <MessageScrollerContent className="tchat-log">
            {unavailable ? <p className="tchat-note">{t.unavailable}</p> : null}
            {!unavailable && rows.length === 0 ? <p className="tchat-note">{t.empty}</p> : null}
            {rows.map(({ message, startsRun, endsRun, showTime }) => {
              const own = message.userId === currentUserId;
              const isPending = message.id.startsWith("tmp-");
              const name = names.get(message.userId) ?? t.formerMember;
              return (
                <MessageScrollerItem key={message.id} messageId={message.id} className="tchat-item" data-run-start={startsRun || undefined}>
                  {showTime ? (
                    <p className="tchat-time">
                      <time dateTime={message.createdAt} suppressHydrationWarning>
                        <strong>{dayLabel(message.createdAt)}</strong> {timeFmt.format(new Date(message.createdAt))}
                      </time>
                    </p>
                  ) : null}
                  <Message align={own ? "end" : "start"} className="tchat-msg">
                    {own ? null : (
                      <MessageAvatar className="tchat-avatar" aria-hidden="true">
                        {endsRun ? <Face name={name} src={photos.get(message.userId)} /> : null}
                      </MessageAvatar>
                    )}
                    <MessageContent className="tchat-content">
                      {!own && startsRun ? <MessageHeader className="tchat-name">{name}</MessageHeader> : null}
                      <Bubble
                        align={own ? "end" : "start"}
                        variant={own ? "default" : "secondary"}
                        className="tchat-bubble"
                        data-own={own || undefined}
                        data-tail={endsRun || undefined}
                        data-pending={isPending || undefined}
                      >
                        <BubbleContent>
                          <span className="sr-only">{own ? t.you : name}, {timeFmt.format(new Date(message.createdAt))}: </span>
                          {message.body}
                        </BubbleContent>
                      </Bubble>
                      {own && (isPending || message.id === lastOwnId) && endsRun ? (
                        <MessageFooter className="tchat-status">{isPending ? t.sending : t.sent}</MessageFooter>
                      ) : null}
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>
              );
            })}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton className="tchat-newest">{t.newest}</MessageScrollerButton>
      </MessageScroller>

      <form className="tchat-compose" onSubmit={send}>
        {error ? <p role="alert" className="tchat-error">{error}</p> : null}
        <div className="tchat-pill">
          <label htmlFor="tchat-input" className="sr-only">{t.label}</label>
          <textarea
            id="tchat-input"
            ref={inputRef}
            rows={1}
            className="tchat-input"
            placeholder={t.placeholder}
            value={text}
            maxLength={TEAM_MESSAGE_MAX}
            disabled={unavailable}
            onChange={(e) => { setText(e.target.value); resize(); }}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="tchat-send" aria-label={t.send} disabled={unavailable || !text.trim()}>
            <span className="tchat-send-dot"><ArrowUp aria-hidden="true" /></span>
          </button>
        </div>
      </form>
    </section>
    </div>
  );
}
