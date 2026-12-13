import type { ReactNode } from "react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { stockSr as t } from "@/lib/i18n/stock";
import { cn } from "@/lib/utils/cn";

/** Skladište page wrapper + hero, shared by the list and the no-venue / error state. */
export function StockPage({ lead, actions, children }: {
  lead: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SpotlightGroup className={cn("ws-page stock-page", workspaceFx.page)}>
      <WorkspaceHero photo="prep"
        id="stock-title"
        title={t.title}
        lead={lead}
        actions={actions}
      />
      {children}
    </SpotlightGroup>
  );
}
