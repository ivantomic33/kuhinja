"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, Copy, ImageDown, Link2, Link2Off, MessageCircle, Phone } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { getSchedulePreview } from "@/lib/schedule/exports-preview";
import { weekNumber } from "@/lib/schedule/math";
import type { PublicSchedule } from "@/lib/schedule/types";
import { SchedulePreview } from "./SchedulePreview";

type ScheduleShareProps = {
  open: boolean;
  onClose: () => void;
  schedule: PublicSchedule;
  url: string;
  /** Owner revoke: invalidates the token so /r/ returns 404. */
  onRevoke?: () => Promise<void>;
};

export function ScheduleShare({
  open,
  onClose,
  schedule,
  url,
  onRevoke,
}: ScheduleShareProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [copied, setCopied] = useState(false);
  const preview = useMemo(() => getSchedulePreview(schedule), [schedule]);
  const activeUrl = revoked ? "" : url;

  async function copy() {
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast("Link kopiran", "success");
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      toast("Kopiraj označeni link.");
    }
  }

  async function saveImage() {
    setSaving(true);
    try {
      // Canvas PNG export is heavy — load only on user action.
      const { createSchedulePng, downloadScheduleFile } = await import(
        "@/lib/schedule/exports-browser"
      );
      const png = await createSchedulePng(schedule);
      downloadScheduleFile(
        png,
        `raspored-n${weekNumber(schedule.monday)}-${schedule.monday}.png`,
      );
    } catch {
      toast("Slika rasporeda nije sačuvana.", "danger");
    } finally {
      setSaving(false);
    }
  }

  function shareWith(app: "whatsapp" | "viber") {
    const encoded = encodeURIComponent(
      new URL(activeUrl, window.location.origin).href,
    );
    if (app === "whatsapp") {
      window.open(`https://wa.me/?text=${encoded}`, "_blank", "noopener,noreferrer");
    } else {
      window.location.assign(`viber://forward?text=${encoded}`);
    }
  }

  async function revoke() {
    if (!onRevoke || revoking || revoked) return;
    setRevoking(true);
    try {
      await onRevoke();
      setRevoked(true);
      toast("Link je opozvan. Stari URL više ne radi.", "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Link nije opozvan.",
        "danger",
      );
    } finally {
      setRevoking(false);
    }
  }

  return (
    <BottomSheet
      id="rShareModal"
      open={open}
      onClose={onClose}
      title="Podeli raspored"
      description={`${preview.week} · ${schedule.venueName}`}
      className="r-share-modal"
      footer={
        <div className="r-export-actions">
          <PrimaryButton onClick={onClose}>Gotovo</PrimaryButton>
        </div>
      }
    >
      <div className="r-share-hero">
        <span className="r-share-hero-ic" aria-hidden="true"><Link2 /></span>
        <div>
          <label className="r-share-hero-title" htmlFor={inputId}>Link za zaposlene</label>
          <p>Samo pregled, bez naloga. Pošalji ga ekipi i svako vidi svoje smene.</p>
        </div>
      </div>
      <div className="r-share-link">
        <div className="field-input">
          <Link2 size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            id={inputId}
            value={revoked ? "Link opozvan" : activeUrl}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
        <PrimaryButton disabled={!activeUrl} onClick={copy}
          leftIcon={copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}>
          {copied ? "Kopirano" : "Kopiraj link"}
        </PrimaryButton>
      </div>
      <p className="rp-label r-share-or">Pošalji direktno</p>
      <div className="r-share-btns">
        <button type="button" className="r-share-tile focus-ring" disabled={!activeUrl} onClick={() => shareWith("whatsapp")}>
          <span className="r-share-tile-ic whatsapp" aria-hidden="true"><MessageCircle /></span>
          <b>WhatsApp</b><small>Grupa ekipe</small>
        </button>
        <button type="button" className="r-share-tile focus-ring" disabled={!activeUrl} onClick={() => shareWith("viber")}>
          <span className="r-share-tile-ic viber" aria-hidden="true"><Phone /></span>
          <b>Viber</b><small>Prosledi link</small>
        </button>
        <button type="button" className="r-share-tile focus-ring" disabled={saving} aria-busy={saving || undefined} onClick={() => void saveImage()}>
          <span className="r-share-tile-ic image" aria-hidden="true"><ImageDown /></span>
          <b>{saving ? "Pravim sliku…" : "Sačuvaj sliku"}</b><small>PNG za oglasnu tablu</small>
        </button>
      </div>
      <p className="rp-label">Ovako ga vide zaposleni</p>
      <SchedulePreview preview={preview} titleId={`${inputId}-preview`} />
      {onRevoke ? (
        <div className="r-share-link mt-3">
          <PrimaryButton
            variant="secondary"
            loading={revoking}
            disabled={revoked}
            onClick={() => void revoke()}
            leftIcon={<Link2Off aria-hidden="true" />}
          >
            {revoked ? "Link opozvan" : "Opozovi link"}
          </PrimaryButton>
        </div>
      ) : null}
    </BottomSheet>
  );
}
