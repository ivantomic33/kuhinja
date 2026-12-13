import type { ReactNode } from "react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { uvozPageSr as U } from "@/lib/i18n/uvoz-page";
import { cn } from "@/lib/utils/cn";

/** Uvoz page wrapper + hero, shared by the kasa and Excel tabs. */
export function UvozPage({ lead, children }: { lead: ReactNode; children: ReactNode }) {
  return (
    <SpotlightGroup className={cn("ws-page uvoz-page", workspaceFx.page)}>
      <WorkspaceHero photo="receipt"
        id="uvoz-title"
        title={U.title}
        lead={lead}
      />
      {children}
    </SpotlightGroup>
  );
}
