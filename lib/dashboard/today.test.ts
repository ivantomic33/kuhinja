import { expect, it } from "vitest";
import type { ScheduleWeek } from "@/lib/schedule/types";
import { tablaCrew, tablaGap } from "./today";

function week(mode: ScheduleWeek["mode"]): ScheduleWeek {
  return {
    mode,
    plan: "pro",
    venue: { id: "v", name: "Kafana" },
    locations: [],
    monday: "2026-11-30",
    today: "2026-12-01",
    employees: [
      { id: "e1", full_name: "Marko Petrović", role: "Kuvar", hourly_rate_rsd: null },
      { id: "e2", full_name: "Ana Đorđević", role: "Konobarica", hourly_rate_rsd: null },
    ],
    assignments: [
      { employee_id: "e2", date: "2026-12-01", code: "P", custom_start: null, custom_end: null },
      { employee_id: "e1", date: "2026-12-01", code: "J", custom_start: null, custom_end: null },
      { employee_id: "e1", date: "2026-12-04", code: "J", custom_start: null, custom_end: null },
      { employee_id: "e1", date: "2026-11-30", code: "J", custom_start: null, custom_end: null },
    ],
    publication: null,
    requests: [],
    coworkers: [],
    notifications: [],
  };
}

it("lists today's crew J → P with the template time and J/P counts", () => {
  const crew = tablaCrew(week("owner"))!;
  expect(crew.people.map((person) => [person.name, person.code, person.time])).toEqual([
    ["Marko Petrović", "J", "07–15"],
    ["Ana Đorđević", "P", "15–23"],
  ]);
  expect(crew.codes).toEqual([{ code: "J", count: 1 }, { code: "P", count: 1 }]);
  expect(tablaCrew(week("employee"))).toBeNull();
  expect(tablaCrew(null)).toBeNull();
});

it("returns the first coverage gap from today on (existing analyzeWeek text)", () => {
  const gap = tablaGap(week("owner"))!;
  expect(gap.title).toBe("Pet 04.12. uveče");
  expect(gap.text).toBe("Niko nije u smeni popodne. Dodaj bar jednu osobu.");
  expect(tablaGap(week("employee"))).toBeNull();
});
