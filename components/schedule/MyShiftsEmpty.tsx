import { CalendarDays, Clock3, UserRound } from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { ScheduleHero, SchedulePage } from "./ScheduleHero";
import { myShiftsSr as M } from "@/lib/i18n/people-pages";
import { dayShort, shortDate, weekDates, weekNumber, weekStart } from "@/lib/schedule/math";
import { cn } from "@/lib/utils/cn";

const belgradeDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade" });

/**
 * Cook without a linked schedule employee (§9.6). Same anatomy as „Moje smene“ with data:
 * KPIs with empty values, the current week strip, and the message inside the week card.
 */
export function MyShiftsEmpty({ today = belgradeDay.format(new Date()) }: { today?: string }) {
  const monday = weekStart(today);
  const dates = weekDates(monday);
  return (
    <SchedulePage className="r-myshifts">
      <ScheduleHero id="myshifts-title" title={M.title} lead={`Nedelja ${weekNumber(monday)} · ${shortDate(dates[0]!)}–${shortDate(dates[6]!)}`} />
      <div className={cn("r-kpis r-kpis-3", fx.kpis)}>
        <KpiCard label={M.kpiHours} value="0" suffix="h" icon={<Clock3 />} tone="muted" />
        <KpiCard label={M.kpiNext} value={M.kpiNextNone} tone="muted" icon={<CalendarDays />} />
        <KpiCard label={M.kpiFree} value="—" tone="muted" icon={<UserRound />} />
      </div>
      <section data-spotlight className="tp-card tb-cd fx-spot-border r-my-card" aria-label={`Nedelja ${weekNumber(monday)}`}>
        <div className="r-panel-head r-my-head"><h2>Nedelja {weekNumber(monday)}</h2><span className="r-my-hint">{M.onlyMine}</span></div>
        <p className="r-empty px-[18px]">{M.notLinked}</p>
        <ol className="r-myweek r-myweek-7">
          {dates.map((date, day) => {
            const isToday = date === today;
            return (
              <li className={cn("r-myday", isToday && "today")} key={date} aria-current={isToday ? "date" : undefined}>
                <span className="r-myday-h"><b>{dayShort[day]}{isToday ? ` ${M.today}` : ""}</b><span>{shortDate(date)}</span></span>
                <span className="r-myday-off">—</span>
              </li>
            );
          })}
        </ol>
      </section>
    </SchedulePage>
  );
}
