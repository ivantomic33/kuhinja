import type { ReactNode } from "react";
import { CalendarDays, Clock3, Send, Users } from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { WorkspaceHero, workspaceFx } from "@/components/ui/WorkspaceHero";
import { cn } from "@/lib/utils/cn";

/** Raspored / Moje smene hero, shared by the grid, the lock panel and the empty states. */
export function ScheduleHero({ id = "schedule-title", title, pill, lead, actions }: {
  id?: string;
  title: string;
  pill?: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <WorkspaceHero
      id={id}
      title={title}
      pill={pill}
      lead={lead}
      actions={actions}
      icon={<CalendarDays />}
      orbit={[<Clock3 key="c" />, <Users key="u" />, <Send key="s" />]}
    />
  );
}

/** Page wrapper with the cursor glow and glass cards (workspace-fx). */
export function SchedulePage({ className, children }: { className?: string; children: ReactNode }) {
  return <SpotlightGroup className={cn("ws-page", workspaceFx.page, className)}>{children}</SpotlightGroup>;
}
