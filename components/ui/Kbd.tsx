import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

/** Keyboard key, API-compatible with shadcn/ui `kbd`. */
export function Kbd({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <kbd data-slot="kbd" className={cn("ui-kbd", className)} {...rest} />;
}

export function KbdGroup({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <kbd data-slot="kbd-group" className={cn("ui-kbd-group", className)} {...rest} />;
}
