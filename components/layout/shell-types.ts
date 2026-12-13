import type { Role } from "@/lib/auth/permissions";
import type { PlanId } from "@/lib/plan/entitlements";

/** Server-resolved shell data (role never comes only from the client store). */
export type ShellContext = {
  role: Role;
  /** Active workspace id (null without a membership). */
  workspaceId?: string | null;
  plan: PlanId;
  venueName: string | null;
  venueCount: number;
  /** Open Trebovanje rows for the šef badge; null = unknown (badge hidden). */
  trebovanjeCount: number | null;
  displayName: string;
  roleLabel: string;
  initials: string;
  /** Profile photo (public avatars bucket); null shows the initials. */
  avatarUrl?: string | null;
  email?: string | null;
  isAdmin: boolean;
};

/** Cookie with the desktop sidebar state ("rail" = collapsed); read on the server so the first paint has the right width. */
export const SIDEBAR_COOKIE = "tp_sidebar";

export function initialsFrom(name?: string | null, fallback = "T"): string {
  const source = (name || fallback).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return source.slice(0, 1).toUpperCase() || fallback;
}
