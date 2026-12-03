import assert from "node:assert/strict";
import test from "node:test";
import { HACCP_PLAN, HACCP_POINT_TYPES, isOutOfRange } from "../lib/haccp/limits.ts";

test("every point type has a plan row", () => {
  assert.deepEqual(HACCP_PLAN.map((row) => row.type), [...HACCP_POINT_TYPES]);
});

test("isOutOfRange respects inclusive limits", () => {
  assert.equal(isOutOfRange("hladnjak", 5), false);
  assert.equal(isOutOfRange("hladnjak", 5.1), true);
  assert.equal(isOutOfRange("hladnjak", -0.5), true);
  assert.equal(isOutOfRange("zamrzivac", -18), false);
  assert.equal(isOutOfRange("zamrzivac", -12), true);
  assert.equal(isOutOfRange("toplo", 63), false);
  assert.equal(isOutOfRange("toplo", 58), true);
  assert.equal(isOutOfRange("termicka", 74.9), true);
  assert.equal(isOutOfRange("termicka", 80), false);
});
