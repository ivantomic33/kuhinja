import assert from "node:assert/strict";
import test from "node:test";
import { smoothPath } from "../lib/dashboard/chart-path.ts";

const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

test("smoothPath: empty, single point and two points", () => {
  assert.equal(smoothPath([]), "");
  assert.equal(smoothPath([{ x: 0, y: 5 }]), "M0,5");
  assert.equal(smoothPath([{ x: 0, y: 5 }, { x: 10, y: 0 }]), "M0,5 L10,0");
});

test("smoothPath: one cubic per segment, ends on the last point", () => {
  const d = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 20, y: 10 }, { x: 30, y: 5 }]);
  assert.equal(d.match(/C/g).length, 3);
  assert.ok(d.endsWith("30,5"));
});

test("smoothPath: control points never leave the data's y range (no overshoot)", () => {
  const points = [{ x: 0, y: 100 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 80 }, { x: 40, y: 20 }];
  const ys = numbers(smoothPath(points)).filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...ys) >= 0, `min y ${Math.min(...ys)}`);
  assert.ok(Math.max(...ys) <= 100, `max y ${Math.max(...ys)}`);
});
