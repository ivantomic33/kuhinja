import type { ReactNode } from "react";
import { ChefHat, Scale, Trash2, TrendingDown } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";

/** Otpad page wrapper + hero, shared by the log, the Pro lock and the no-workspace state. */
export function WastePage({ lead, actions, children }: {
  lead: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SpotlightGroup className={cn("ws-page waste-page", workspaceFx.page)}>
      <WorkspaceHero
        id="waste-title"
        title="Otpad"
        lead={lead}
        actions={actions}
        icon={<Trash2 />}
        orbit={[<Scale key="s" />, <TrendingDown key="t" />, <ChefHat key="c" />]}
      />
      {children}
    </SpotlightGroup>
  );
}
