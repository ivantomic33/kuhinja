import { describe, expect, it } from "vitest";
import {
  belgradePreviousMonthBounds,
  belgradePreviousQuarterBounds,
  boundsForPreset,
  detectPreset,
} from "./period";

describe("normativi period", () => {
  it("previous month wraps year", () => {
    const bounds = belgradePreviousMonthBounds(
      new Date("2026-01-15T12:00:00+01:00"),
    );
    expect(bounds).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });

  it("previous month in mid year", () => {
    const bounds = belgradePreviousMonthBounds(
      new Date("2026-05-10T12:00:00+02:00"),
    );
    expect(bounds).toEqual({ from: "2026-04-01", to: "2026-04-30" });
  });

  it("previous quarter Q14 — May → Q1", () => {
    const bounds = belgradePreviousQuarterBounds(
      new Date("2026-05-20T12:00:00+02:00"),
    );
    expect(bounds).toEqual({ from: "2026-01-01", to: "2026-03-31" });
  });

  it("previous quarter from February → prior Q4", () => {
    const bounds = belgradePreviousQuarterBounds(
      new Date("2026-02-01T12:00:00+01:00"),
    );
    expect(bounds).toEqual({ from: "2025-10-01", to: "2025-12-31" });
  });

  it("detects last_month preset", () => {
    const instant = new Date("2026-05-15T12:00:00+02:00");
    const bounds = boundsForPreset("last_month", instant);
    expect(detectPreset(bounds.from, bounds.to, instant)).toBe("last_month");
  });
});
