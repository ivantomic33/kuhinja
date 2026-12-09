import assert from "node:assert/strict";
import test from "node:test";
import { stepFor, stepQty } from "../lib/trebovanje/qty-step.ts";

test("stepFor: unit-sized steps", () => {
  assert.equal(stepFor("g"), 100);
  assert.equal(stepFor("kg"), 0.5);
  assert.equal(stepFor("l"), 0.5);
  assert.equal(stepFor("kom"), 1);
  assert.equal(stepFor("pak"), 1);
});

test("stepQty: snaps off-step values to the step grid", () => {
  assert.equal(stepQty(0.06, "kg", 1), 0.5);
  assert.equal(stepQty(0.06, "kg", -1), 0);
  assert.equal(stepQty(1.2, "kg", 1), 1.5);
  assert.equal(stepQty(1.2, "kg", -1), 1);
});

test("stepQty: on-step values move one full step, never below 0", () => {
  assert.equal(stepQty(1.5, "kg", 1), 2);
  assert.equal(stepQty(1.5, "kg", -1), 1);
  assert.equal(stepQty(0, "kom", -1), 0);
  assert.equal(stepQty(300, "g", 1), 400);
  assert.equal(stepQty(Number.NaN, "kom", 1), 1);
});
