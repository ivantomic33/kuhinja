import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

/**
 * Chat message row, API-compatible with shadcn/ui `message`:
 * `Message` > `MessageAvatar` + `MessageContent` > (`MessageHeader`, `Bubble`…, `MessageFooter`).
 * The avatar sits at the bottom of the row; `align="end"` mirrors the row for the current user.
 */
export function Message({ align = "start", className, ...rest }: HTMLAttributes<HTMLDivElement> & { align?: "start" | "end" }) {
  return <div data-slot="message" data-align={align} className={cn("ui-message", className)} {...rest} />;
}

export function MessageGroup({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-group" className={cn("ui-message-group", className)} {...rest} />;
}

export function MessageAvatar({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-avatar" className={cn("ui-message-avatar", className)} {...rest} />;
}

export function MessageContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-content" className={cn("ui-message-content", className)} {...rest} />;
}

export function MessageHeader({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-header" className={cn("ui-message-header", className)} {...rest} />;
}

export function MessageFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-footer" className={cn("ui-message-footer", className)} {...rest} />;
}
