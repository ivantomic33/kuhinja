"use client";

import { createContext, useContext, useState, type HTMLAttributes, type ImgHTMLAttributes } from "react";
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
