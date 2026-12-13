import type { ReactNode } from "react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";

/** Narudžbine page wrapper + hero, shared by the list, the lock panel and the detail page. */
export function PoPage({ id = "po-title", title, pill, lead, actions, before, children }: {
  id?: string;
  title: string;
  pill?: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
  /** Rendered above the hero (detail page back link). */
  before?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SpotlightGroup className={cn("ws-page po-page", workspaceFx.page)}>
      {before}
      <WorkspaceHero photo="receipt"
        id={id}
        title={title}
        pill={pill}
        lead={lead}
        actions={actions}
      />
      {children}
    </SpotlightGroup>
  );
}
