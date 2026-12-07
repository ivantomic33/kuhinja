"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Copy, Mail, MessageCircle, Phone, Settings2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useToast } from "@/components/ui/Toast";
import { poPageSr as P } from "@/lib/i18n/purchase-orders-page";
import { getPurchaseOrderText, markPurchaseOrderCopied } from "@/lib/purchase-orders/actions";

type Loaded = { text: string; phone: string | null; email: string | null };

const btn =
  "focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] border px-3 text-ui-sm font-semibold no-underline [&_svg]:size-4";

/**
 * "Pošalji narudžbinu": loads the templated text into an editable textarea, then
 * copy / Viber / WhatsApp / e-mail. Any send action marks a draft as sent (once).
 */
export function SendOrderSheet({
  orderId,
  orderNumber,
  status,
  onClose,
}: {
  orderId: string | null;
  orderNumber?: number;
  status?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const marked = useRef(false);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    marked.current = false;
    setLoaded(null);
    setError(null);
    getPurchaseOrderText({ orderId }).then((result) => {
      if (cancelled) return;
      if ("error" in result) { setError(result.error.message); return; }
      setLoaded({ text: result.data.text, phone: result.data.phone, email: result.data.email });
      setText(result.data.text);
    });
    return () => { cancelled = true; };
  }, [orderId]);

  async function markSent(channel: string) {
    if (!orderId || marked.current || (status && status !== "nacrt")) return;
    marked.current = true;
    const sent = await markPurchaseOrderCopied({ orderId, sentTo: channel.slice(0, 320) });
    if ("error" in sent) { marked.current = false; setError(sent.error.message); return; }
    toast(P.sendDone, "success");
    router.refresh();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError(P.copyFailed);
      return;
    }
    toast(P.sendCopied, "success");
    void markSent("clipboard");
  }

  const encoded = encodeURIComponent(text);
  const subject = encodeURIComponent(P.sendEmailSubject.replace("{n}", String(orderNumber ?? "")));
  const ready = loaded !== null && text.trim().length > 0;

  return (
    <BottomSheet
      open={orderId !== null}
      onClose={onClose}
      title={orderNumber ? `${P.sendTitle} #${orderNumber}` : P.sendTitle}
      description={P.sendLead}
      footer={
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btn} border-transparent bg-accent text-on-accent hover:opacity-90`} disabled={!ready} onClick={copy}>
              <Copy aria-hidden="true" />{P.sendCopy}
            </button>
            <a
              className={`${btn} border-border-strong text-text hover:bg-surface-2`}
              aria-disabled={!ready || undefined}
              href={ready ? `viber://forward?text=${encoded}` : undefined}
              onClick={() => ready && void markSent("viber")}
            >
              <Phone aria-hidden="true" />{P.sendViber}
            </a>
            <a
              className={`${btn} border-border-strong text-text hover:bg-surface-2`}
              aria-disabled={!ready || undefined}
              href={ready ? `https://wa.me/${loaded?.phone ?? ""}?text=${encoded}` : undefined}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => ready && void markSent("whatsapp")}
            >
              <MessageCircle aria-hidden="true" />{P.sendWhatsApp}
            </a>
            {loaded?.email ? (
              <a
                className={`${btn} border-border-strong text-text hover:bg-surface-2`}
                href={ready ? `mailto:${loaded.email}?subject=${subject}&body=${encoded}` : undefined}
                onClick={() => ready && void markSent(`email:${loaded.email}`)}
              >
                <Mail aria-hidden="true" />{P.sendEmail}
              </a>
            ) : null}
          </div>
          {status === "nacrt" ? <p className="text-center text-ui-xs text-text-3">{P.sendMarkHint}</p> : null}
        </div>
      }
    >
      <div className="grid gap-2 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <label className="field-label" htmlFor="po-send-text">{P.sendLabel}</label>
          <Link href="/settings/restoran" className="inline-flex items-center gap-1 text-ui-xs font-semibold text-text-2 no-underline hover:text-accent">
            <Settings2 className="size-3.5" aria-hidden="true" />{P.sendEditTemplate}
          </Link>
        </div>
        {error ? <p role="alert" className="text-ui-sm text-danger-text">{error}</p> : null}
        <textarea
          id="po-send-text"
          className="focus-ring min-h-64 w-full resize-y rounded-[12px] border border-border-strong bg-surface-2 px-3.5 py-3 text-ui-sm leading-relaxed text-text"
          value={loaded ? text : P.sendLoading}
          readOnly={!loaded}
          aria-busy={!loaded || undefined}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
    </BottomSheet>
  );
}
