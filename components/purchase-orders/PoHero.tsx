import type { ReactNode } from "react";
import { FileText, PackageCheck, Send, Truck } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";

/** Narudžbenice page wrapper + hero, shared by the list, the lock panel and the detail page. */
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
      <WorkspaceHero
        id={id}
        title={title}
        pill={pill}
        lead={lead}
        actions={actions}
        icon={<FileText />}
        orbit={[<Truck key="t" />, <Send key="s" />, <PackageCheck key="p" />]}
      />
      {children}
    </SpotlightGroup>
  );
}
