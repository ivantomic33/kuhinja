import { describe, expect, it } from "vitest";
import type { ScheduleWeek } from "@/lib/schedule/types";
import { shiftCrew, shiftForHour } from "./today";

const base: ScheduleWeek = {
  mode: "owner",
  plan: "pro",
  venue: { id: "v", name: "Lokal" },
  locations: [],
  monday: "2026-11-30",
  today: "2026-12-01",
  employees: [
    { id: "a", full_name: "Marko Petrović", role: "Kuvar", hourly_rate_rsd: null, login_email: "marko@example.com" },
    { id: "b", full_name: "Jelena Simić", role: "Pomoćni kuvar", hourly_rate_rsd: null },
    { id: "c", full_name: "Stefan Marić", role: "Kuvar", hourly_rate_rsd: null },
  ],
  assignments: [
    { employee_id: "a", date: "2026-12-01", code: "J", custom_start: null, custom_end: null },
    { employee_id: "b", date: "2026-12-01", code: "J", custom_start: null, custom_end: null },
    { employee_id: "c", date: "2026-12-01", code: "P", custom_start: null, custom_end: null },
    { employee_id: "c", date: "2026-12-02", code: "J", custom_start: null, custom_end: null },
  ],
  publication: null,
  requests: [],
  coworkers: [],
  notifications: [],
};

describe("shiftCrew (§9.5)", () => {
  it("maps hours to template shifts", () => {
    expect(shiftForHour(8)).toBe("J");
    expect(shiftForHour(16)).toBe("P");
    expect(shiftForHour(23)).toBe("N");
    expect(shiftForHour(3)).toBe("N");
  });

  it("lists today's crew and the next shift, chip only for the linked user", () => {
    const crew = shiftCrew(base, "MARKO@example.com", 9);
    expect(crew.myShift).toBe("J");
    expect(crew.current?.people.map((p) => p.name)).toEqual(["Marko Petrović", "Jelena Simić"]);
    expect(crew.next).toEqual({ code: "P", names: ["Stefan Marić"] });
    expect(shiftCrew(base, "owner@example.com", 9).myShift).toBeNull();
  });

  it("hides the crew in employee mode and without data", () => {
    expect(shiftCrew(null, null, 9)).toEqual({ myShift: null, current: null, next: null });
    const employee = { ...base, mode: "employee" as const, publication: { publishedAt: "2026-11-28T10:00:00Z", publisherName: "Ivan" } };
    const crew = shiftCrew(employee, null, 9);
    expect(crew.current).toBeNull();
    expect(crew.myShift).toBe("J");
  });
});
