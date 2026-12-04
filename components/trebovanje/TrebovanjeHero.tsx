import type { ReactNode } from "react";
import { ClipboardList, Package, Truck, Users } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { cn } from "@/lib/utils/cn";

/** Trebovanje page wrapper + hero, shared by the šef list, the kuvar form and the no-venue state. */
export function TrebovanjePage({ pill, lead, actions, className, children }: {
  pill?: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SpotlightGroup className={cn("ws-page trebovanje-page", workspaceFx.page, className)}>
      <WorkspaceHero
        id="trebovanje-title"
        title={t.title}
        pill={pill}
        lead={lead}
        actions={actions}
        icon={<ClipboardList />}
        orbit={[<Truck key="t" />, <Package key="p" />, <Users key="u" />]}
      />
      {children}
    </SpotlightGroup>
  );
}
