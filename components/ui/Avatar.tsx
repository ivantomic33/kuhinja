"use client";

import { createContext, useContext, useState, type CSSProperties, type HTMLAttributes, type ImgHTMLAttributes } from "react";
import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

type Status = "idle" | "loaded" | "error";
const Ctx = createContext<{ status: Status; setStatus: (status: Status) => void }>({ status: "idle", setStatus: () => {} });

/** Avatar, API-compatible with shadcn/ui `avatar`: image with a fallback shown until it loads. */
export function Avatar({ className, size = "default", ...rest }: HTMLAttributes<HTMLSpanElement> & { size?: "sm" | "default" | "lg" }) {
  const [status, setStatus] = useState<Status>("idle");
  return (
    <Ctx.Provider value={{ status, setStatus }}>
      <span data-slot="avatar" data-size={size} className={cn("ui-avatar", className)} {...rest} />
    </Ctx.Provider>
  );
}

export function AvatarImage({ className, alt = "", onLoad, onError, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const { status, setStatus } = useContext(Ctx);
  if (!rest.src || status === "error") return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small avatars from arbitrary hosts; next/image adds nothing here
    <img
      data-slot="avatar-image"
      alt={alt}
      className={cn("ui-avatar-image", className)}
      hidden={status !== "loaded"}
      ref={(el) => { if (el?.complete && el.naturalWidth > 0 && status !== "loaded") setStatus("loaded"); }}
      onLoad={(event) => { setStatus("loaded"); onLoad?.(event); }}
      onError={(event) => { setStatus("error"); onError?.(event); }}
      {...rest}
    />
  );
}

export function AvatarFallback({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  const { status } = useContext(Ctx);
  if (status === "loaded") return null;
  return <span data-slot="avatar-fallback" className={cn("ui-avatar-fallback", className)} {...rest} />;
}

export type UserAvatarProps = {
  /** Photo URL; null shows the initials. */
  src?: string | null;
  initials: string;
  /** Edge in px (default 32). */
  size?: number;
  /** Small check badge in the corner (originui "avatar/verified"). */
  verified?: boolean;
  verifiedLabel?: string;
  className?: string;
};

/** The signed-in person: photo with initials fallback and an optional verified badge. */
export function UserAvatar({ src, initials, size = 32, verified = false, verifiedLabel = "Verifikovan nalog", className }: UserAvatarProps) {
  return (
    <span className={cn("ui-user-avatar", className)} style={{ "--av": `${size}px` } as CSSProperties}>
      {/* key: a new photo resets the loaded/error state */}
      <Avatar key={src ?? "none"}>
        {src ? <AvatarImage src={src} width={size} height={size} decoding="async" /> : null}
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      {verified ? (
        <span className="ui-user-avatar-badge" role="img" aria-label={verifiedLabel}>
          <BadgeCheck aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}
