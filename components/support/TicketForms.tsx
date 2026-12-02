"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { SendHorizontal } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { createSupportTicket, markSupportRepliesRead, resolveSupportTicket, sendStaffTicketReply, sendUserTicketReply } from "@/lib/support/actions";
import { MESSAGE_LIMIT, SUBJECT_LIMIT, SUPPORT_PATH } from "@/lib/support/tickets";


export function ResolveTicket({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <PrimaryButton variant="secondary" loading={pending} onClick={() => startTransition(async () => {
        setProblem("");
        try {
          const result = await resolveSupportTicket(ticketId);
          if ("error" in result) setProblem(result.error.message);
          else router.refresh();
        } catch {
          setProblem("Status tiketa nije sačuvan.");
        }
      })}>Označi kao rešen</PrimaryButton>
      {problem ? <p role="alert" className="mt-1 text-sm text-danger-text">{problem}</p> : null}
    </div>
  );
}

export function TicketForm({ ticketId, staff = false, latestHref }: { ticketId?: string; staff?: boolean; latestHref?: string }) {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const [pending, startTransition] = useTransition();
  const isNew = !ticketId;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setProblem("");
    startTransition(async () => {
      try {
        const body = fields.get("body");
        if (!ticketId) {
          const result = await createSupportTicket({ subject: fields.get("subject"), body });
          if ("error" in result) {
            setProblem(result.error.message);
            return;
          }
          form.reset();
          router.push(`${SUPPORT_PATH}?tiket=${result.data.id}#support-thread`);
          router.refresh();
          return;
        }
        const send = staff ? sendStaffTicketReply : sendUserTicketReply;
        const result = await send({ ticketId, body });
        if ("error" in result) {
          setProblem(result.error.message);
          return;
        }
        form.reset();
        if (latestHref) router.replace(latestHref);
        router.refresh();
      } catch {
        setProblem("Slanje nije potvrđeno. Proveri vezu i pokušaj ponovo.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="sp-form">
      {isNew ? (
        <label className="sp-label">
          Naslov tiketa
          <input name="subject" required disabled={pending} maxLength={SUBJECT_LIMIT} placeholder="Npr. Ne mogu da sačuvam recept" className="sp-field" />
        </label>
      ) : null}
      <label className="sp-label">
        <span className={isNew ? undefined : "sr-only"}>{isNew ? "Opiši problem" : staff ? "Odgovori kao Support" : "Napiši poruku"}</span>
        <textarea
          name="body"
          required
          disabled={pending}
          maxLength={MESSAGE_LIMIT}
          rows={isNew ? 6 : 3}
          placeholder={isNew ? "Opiši šta se desilo…" : staff ? "Odgovori korisniku…" : "Napiši poruku podršci…"}
          className="sp-field"
        />
      </label>
      {problem ? <p role="alert" className="text-sm text-danger-text">{problem}</p> : null}
      <div className="sp-form-foot">
        <p className="sp-form-hint">{isNew ? "Odgovor stiže u ovaj razgovor." : `Najviše ${MESSAGE_LIMIT} znakova.`}</p>
        <PrimaryButton type="submit" loading={pending} leftIcon={<SendHorizontal className="size-4" aria-hidden="true" />}>
          {isNew ? "Pošalji tiket" : "Pošalji odgovor"}
        </PrimaryButton>
      </div>
    </form>
  );
}

export function MarkRepliesRead({ ticketId, messageIds }: { ticketId: string; messageIds: string[] }) {
  const key = messageIds.join(",");
  useEffect(() => {
    if (!key) return;
    const ids = key.split(",");
    const pending = new Set<string>();
    const visible = new Set<string>();
    const markVisible = () => {
      if (document.hidden) return;
      const messageIds = [...visible].filter((id) => !pending.has(id));
      if (!messageIds.length) return;
      messageIds.forEach((id) => pending.add(id));
      const allowRetry = () => messageIds.forEach((id) => pending.delete(id));
      void markSupportRepliesRead({ ticketId, messageIds }).then((result) => {
        if ("error" in result) allowRetry();
        else window.dispatchEvent(new Event("support-replies-read"));
      }).catch(allowRetry);
    };
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const id = target.getAttribute("data-support-reply");
        if (!id) continue;
        if (isIntersecting) visible.add(id);
        else visible.delete(id);
      }
      markVisible();
    });
    for (const id of ids) {
      const element = document.getElementById(`support-reply-${id}`);
      if (element) observer.observe(element);
    }
    document.addEventListener("visibilitychange", markVisible);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", markVisible);
    };
  }, [ticketId, key]);
  return null;
}
