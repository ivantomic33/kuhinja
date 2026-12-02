import { addDays, analyzeWeek, assignmentTime, shiftCatalog } from "@/lib/schedule/math";
import type { ScheduleWeek } from "@/lib/schedule/types";

export type TablaShiftCode = "J" | "P" | "N";

export type TablaCrewPerson = { id: string; name: string; role: string; code: string; time: string };

export type TablaCrew = {
  people: TablaCrewPerson[];
  /** Counts per J/P/N shift chip (KPI hint). */
  codes: Array<{ code: TablaShiftCode; count: number }>;
};

export type TablaRun = { templateId: string; name: string; done: number; total: number };

export type TablaGap = { title: string; text: string };

/** Tabla "Smene danas": null = no scheduling data (locked plan, employee view or load error). */
export type TablaToday = { crew: TablaCrew | null; run: TablaRun | null; gap?: TablaGap | null } | null;

const CODES: TablaShiftCode[] = ["J", "P", "N"];
const ORDER = ["J", "P", "N", "X"];

/** Today's assignments (owner-mode schedule_load) as the Tabla crew list, ordered J → P → N → custom. */
export function tablaCrew(data: ScheduleWeek | null): TablaCrew | null {
  if (!data || data.mode !== "owner") return null;
  const byEmployee = new Map(data.employees.map((employee) => [employee.id, employee]));
  const catalog = shiftCatalog(data.shiftTimes);
  const people = data.assignments
    .filter((assignment) => assignment.date === data.today && ORDER.includes(assignment.code))
    .map((assignment): TablaCrewPerson | null => {
      const employee = byEmployee.get(assignment.employee_id);
      return employee
        ? { id: employee.id, name: employee.full_name, role: employee.role, code: assignment.code, time: assignmentTime(assignment, catalog) }
        : null;
    })
    .filter((person): person is TablaCrewPerson => person !== null)
    .sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code) || a.time.localeCompare(b.time) || a.name.localeCompare(b.name, "sr"));
  return {
    people,
    codes: CODES.map((code) => ({ code, count: people.filter((person) => person.code === code).length })).filter((row) => row.count > 0),
  };
}

/** First coverage gap ("Rupa") from today to Sunday — existing analyzeWeek rule and text (§0.5 #7). */
export function tablaGap(data: ScheduleWeek | null): TablaGap | null {
  if (!data || data.mode !== "owner") return null;
  const { warnings } = analyzeWeek(data.employees, data.assignments, data.monday, true, shiftCatalog(data.shiftTimes));
  const todayIndex = Array.from({ length: 7 }, (_, day) => addDays(data.monday, day)).indexOf(data.today);
  const gap = warnings.find((warning) => warning.gap && warning.day >= Math.max(0, todayIndex));
  return gap ? { title: gap.title, text: gap.text } : null;
}
