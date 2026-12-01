import { describe, expect, it } from "vitest";
import {
  DEFAULT_VENUE_FOOD_COST_TARGET,
  gaugeGeometry,
  isOverVenueTarget,
  isWithinVenueTarget,
  updateVenueFoodCostTargetSchema,
  venueFoodCostTarget,
  venueTargetLabel,
} from "./food-cost-target";

const venueId = "11111111-1111-4111-8111-111111111111";

describe("venue food cost target", () => {
  it("defaults to 28–32% when the row or columns are missing", () => {
    expect(DEFAULT_VENUE_FOOD_COST_TARGET).toEqual({ min: 28, max: 32 });
    expect(venueFoodCostTarget(null)).toEqual({ min: 28, max: 32 });
    expect(venueFoodCostTarget({})).toEqual({ min: 28, max: 32 });
    expect(venueFoodCostTarget({ target_food_cost_min_pct: "26.50", target_food_cost_max_pct: "30" })).toEqual({ min: 26.5, max: 30 });
    expect(venueFoodCostTarget({ target_food_cost_min_pct: 35, target_food_cost_max_pct: 30 })).toEqual({ min: 28, max: 32 });
  });

  it("validates the update input (uuid, range, min < max, strict)", () => {
    expect(updateVenueFoodCostTargetSchema.safeParse({ venueId, min: 28, max: 32 }).success).toBe(true);
    const inverted = updateVenueFoodCostTargetSchema.safeParse({ venueId, min: 32, max: 32 });
    expect(inverted.success).toBe(false);
    expect(inverted.error?.issues[0]?.message).toBe("Donja granica mora biti manja od gornje.");
    expect(updateVenueFoodCostTargetSchema.safeParse({ venueId: "x", min: 28, max: 32 }).success).toBe(false);
    expect(updateVenueFoodCostTargetSchema.safeParse({ venueId, min: 0, max: 32 }).success).toBe(false);
    expect(updateVenueFoodCostTargetSchema.safeParse({ venueId, min: 28, max: 101 }).success).toBe(false);
    expect(updateVenueFoodCostTargetSchema.safeParse({ venueId, min: 28, max: 32, extra: 1 }).success).toBe(false);
  });

  it("treats only values above max as over target", () => {
    const target = { min: 28, max: 32 };
    expect(isOverVenueTarget(32, target)).toBe(false);
    expect(isOverVenueTarget(32.01, target)).toBe(true);
    expect(isOverVenueTarget(null, target)).toBe(false);
    expect(isWithinVenueTarget(28, target)).toBe(true);
    expect(isWithinVenueTarget(27.9, target)).toBe(false);
    expect(venueTargetLabel(target)).toBe("28–32%");
    expect(venueTargetLabel({ min: 26.5, max: 30 })).toBe("26,5–30%");
  });

  it("places the gauge band and marker on the 20–45% track, clamped", () => {
    expect(gaugeGeometry({ min: 28, max: 32 }, 35.4)).toEqual({ bandLeft: 32, bandWidth: 16, marker: expect.closeTo(61.6, 5) });
    expect(gaugeGeometry({ min: 10, max: 50 }, 60)).toEqual({ bandLeft: 0, bandWidth: 100, marker: 100 });
    expect(gaugeGeometry({ min: 28, max: 32 }, null).marker).toBeNull();
  });
});
