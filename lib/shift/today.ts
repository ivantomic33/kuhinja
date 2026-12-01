import type { ScheduleWeek, TemplateCode } from "@/lib/schedule/types";

/** Shift chip codes shown on Smena (§9.5): Jutro, Popodne, Noć. */
export type CrewShift = Extract<TemplateCode, "J" | "P" | "N">;
const ORDER: CrewShift[] = ["J", "P", "N"];

export type ShiftCrew = {
  /** Signed-in user's own shift today (chip next to the title), else null. */
  myShift: CrewShift | null;
  /** People on the current shift (name + role); null hides the card. */
  current: { code: CrewShift; people: Array<{ name: string; role: string }> } | null;
  next: { code: CrewShift; names: string[] } | null;
};

/** Europe/Belgrade hour → shift by the template hours (J 07–15, P 15–23, N 22–06). */
export function shiftForHour(hour: number): CrewShift {
  if (hour >= 7 && hour < 15) return "J";
  if (hour >= 15 && hour < 22) return "P";
  return "N";
}

function asCrew(code: string): CrewShift | null {
  return (ORDER as string[]).includes(code) ? (code as CrewShift) : null;
}

/**
 * Today's crew from the existing schedule_load payload. Owner mode has every
 * employee's assignments; employee mode has only the caller's own published
 * shifts, so the crew card is hidden there (no co-worker assignments, D27).
 */
export function shiftCrew(data: ScheduleWeek | null, userEmail: string | null, hour: number): ShiftCrew {
  const none: ShiftCrew = { myShift: null, current: null, next: null };
  if (!data) return none;
  const today = data.today;
  if (data.mode === "employee") {
    const own = (data.publication ? data.assignments : []).find((a) => a.date === today);
    return { ...none, myShift: own ? asCrew(own.code) : null };
  }
  const todays = data.assignments.filter((a) => a.date === today);
  const byEmployee = new Map(data.employees.map((e) => [e.id, e]));
  const email = userEmail?.trim().toLowerCase() || null;
  const me = email ? data.employees.find((e) => e.login_email?.trim().toLowerCase() === email) : undefined;
  const mine = me ? todays.find((a) => a.employee_id === me.id) : undefined;
  const myShift = mine ? asCrew(mine.code) : null;
  if (todays.length === 0) return { ...none, myShift };
  const currentCode = myShift ?? shiftForHour(hour);
  const people = (code: CrewShift) =>
    todays
      .filter((a) => a.code === code)
      .map((a) => byEmployee.get(a.employee_id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const currentPeople = people(currentCode);
  const nextCode = ORDER[ORDER.indexOf(currentCode) + 1] ?? null;
  const nextPeople = nextCode ? people(nextCode) : [];
  return {
    myShift,
    current: { code: currentCode, people: currentPeople.map((e) => ({ name: e.full_name, role: e.role })) },
    next: nextCode && nextPeople.length ? { code: nextCode, names: nextPeople.map((e) => e.full_name) } : null,
  };
}
