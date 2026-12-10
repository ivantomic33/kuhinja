"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/ui/Avatar";
import { useToast } from "@/components/ui/Toast";
import { removeAvatarAction, uploadAvatarAction } from "@/lib/auth/profile-actions";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { AvatarInputError, compressAvatar } from "@/lib/profile/avatar-compress";
import { AVATAR_INPUT_TYPES } from "@/lib/profile/avatar";

const copy = settingsPagesSr.nalog.avatar;

/** Moj nalog → Profil: pick a photo (≤ 1 MB), compress it in the browser, upload. */
export function AvatarUpload({ initialUrl, initials, verified }: { initialUrl: string | null; initials: string; verified: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      try {
        const blob = await compressAvatar(file);
        const form = new FormData();
        form.set("avatar", blob, blob.type === "image/webp" ? "avatar.webp" : "avatar.jpg");
        const result = await uploadAvatarAction(form);
        if ("error" in result) { setError(result.error.code === "VALIDATION_ERROR" ? result.error.message : copy.error); return; }
        setUrl(result.data.url);
        toast(copy.saved, "success");
        router.refresh();
      } catch (e) {
        setError(e instanceof AvatarInputError ? e.message : copy.error);
      } finally {
        if (inputRef.current) inputRef.current.value = "";
      }
    });
  }

  function onRemove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeAvatarAction();
        if ("error" in result) { setError(copy.error); return; }
        setUrl(null);
        toast(copy.removed, "success");
        router.refresh();
      } catch {
        setError(copy.error);
      }
    });
  }

  return (
    <div className="st-photo" aria-busy={pending || undefined}>
      <button type="button" className="st-photo-pick focus-ring" disabled={pending} onClick={() => inputRef.current?.click()}
        aria-label={url ? copy.change : copy.choose}>
        <UserAvatar src={url} initials={initials} size={72} verified={verified} verifiedLabel={copy.verified} />
        <span className="st-photo-cam" aria-hidden="true"><Camera /></span>
      </button>
      <div className="min-w-0">
        <b className="block text-ui-sm font-semibold text-text">{copy.label}</b>
        <p id="st-photo-hint" className="mt-0.5 text-ui-xs text-text-3">{copy.hint}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="st-btn-sm focus-ring" disabled={pending} onClick={() => inputRef.current?.click()} aria-describedby="st-photo-hint">
            <Camera aria-hidden="true" />{pending ? copy.saving : url ? copy.change : copy.choose}
          </button>
          {url ? (
            <button type="button" className="st-btn-sm is-quiet focus-ring" disabled={pending} onClick={onRemove}>
              <Trash2 aria-hidden="true" />{copy.remove}
            </button>
          ) : null}
        </div>
        {error ? <p role="alert" className="mt-1.5 text-ui-sm text-danger">{error}</p> : null}
      </div>
      <input ref={inputRef} type="file" accept={AVATAR_INPUT_TYPES.join(",")} hidden onChange={(e) => onPick(e.target.files?.[0])} />
    </div>
  );
}
