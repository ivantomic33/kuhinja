import { describe, expect, it } from "vitest";
import { belgradeHour, belgradeTime, pickShiftTemplate, todayLead } from "./template-cookie";

describe("Smena template cookie + time helpers", () => {
  const list = [{ id: "b", name: "Večernja" }, { id: "a", name: "Jutarnja priprema" }];
  it("prefers a visible cookie template, else the first by name", () => {
    expect(pickShiftTemplate(list, "b")).toBe("b");
    expect(pickShiftTemplate(list, "gone")).toBe("a");
    expect(pickShiftTemplate(list, null)).toBe("a");
    expect(pickShiftTemplate([], "a")).toBeNull();
  });
  it("formats Belgrade dates and times", () => {
    expect(todayLead(new Date("2026-12-01T10:00:00Z"))).toBe("Utorak, 01.12.2026.");
    expect(belgradeTime("2026-12-01T09:12:00Z")).toBe("10:12");
    expect(belgradeTime(null)).toBe("");
    expect(belgradeHour(new Date("2026-12-01T22:30:00Z"))).toBe(23);
  });
});
