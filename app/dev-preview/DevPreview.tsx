"use client";

import { useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { ShellContext } from "@/components/layout/shell-types";
import type { Role } from "@/lib/auth/permissions";
import type { PlanId } from "@/lib/plan/entitlements";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { AppQueryProvider } from "@/lib/query/provider";
import { resolvePlanDetails } from "@/lib/supabase/plan";

// Dev-only fixture (never rendered in production: page.tsx 404s outside `next dev`).
const BASE: ShellContext = {
  role: "owner",
  workspaceId: null,
  plan: "business",
  venueName: "Restoran Novi Sad",
  venueCount: 1,
  trebovanjeCount: 3,
  displayName: "dix",
  roleLabel: "Vlasnik",
  initials: "D",
  avatarUrl: null,
  email: null,
  isAdmin: false,
};

export function DevPreview({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>("owner");
  const [plan, setPlan] = useState<PlanId>("business");
  const shell = { ...BASE, role, plan };

  return (
    <AppQueryProvider>
      <MotionProvider>
        {/* key: PlanBootstrap seeds the plan cache once per mount, so a plan switch remounts the shell. */}
        <AppShell key={plan} shell={shell} initialPlan={{ ...resolvePlanDetails(plan, null, null), accountName: "dix", email: null }}>
          {children}
          {/* Role is shell-only; plan also feeds usePlan (the Tabla keeps its own sample plan). */}
          <div className="fixed right-3 bottom-20 z-50 flex max-w-[calc(100vw-24px)] flex-wrap gap-1 rounded-xl border border-border bg-surface p-1.5 shadow-lg lg:bottom-3">
            {([["tabla", "/dev-preview"], ["recepti", "/dev-preview?tab=recepti"], ["smena", "/dev-preview?tab=smena"], ["raspored", "/dev-preview?tab=raspored"], ["academy", "/dev-preview?tab=academy"], ["popis", "/dev-preview?tab=popis"]] as const).map(([label, href]) => (
              <a key={label} href={href} className="focus-ring flex min-h-8 items-center rounded-lg px-2 text-xs text-text-2 hover:text-accent">{label}</a>
            ))}
            {(["owner", "manager", "chef", "cook"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
                className="focus-ring min-h-8 rounded-lg px-2 text-xs text-text-2 aria-pressed:bg-surface-2 aria-pressed:text-accent">{r}</button>
            ))}
            {(["free", "pro", "business"] as const).map((p) => (
              <button key={p} type="button" onClick={() => setPlan(p)} aria-pressed={plan === p}
                className="focus-ring min-h-8 rounded-lg px-2 text-xs text-text-2 aria-pressed:bg-surface-2 aria-pressed:text-accent">{p}</button>
            ))}
          </div>
        </AppShell>
      </MotionProvider>
    </AppQueryProvider>
  );
}
