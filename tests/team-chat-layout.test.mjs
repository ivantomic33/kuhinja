import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutMessages, mergeMessages } from "../lib/workspace/team-chat.ts";

const m = (id, userId, minute) => ({ id, userId, body: id, createdAt: new Date(Date.UTC(2026, 11, 9, 10, minute)).toISOString() });

test("same sender within 5 minutes forms one run", () => {
  const rows = layoutMessages([m("a", "u1", 0), m("b", "u1", 2), m("c", "u2", 3), m("d", "u2", 20)]);
  assert.deepEqual(rows.map((r) => [r.startsRun, r.endsRun]), [[true, false], [false, true], [true, true], [true, true]]);
  assert.deepEqual(rows.map((r) => r.showTime), [true, false, false, false]);
});

test("an hour of silence shows a timestamp and breaks the run", () => {
  const rows = layoutMessages([m("a", "u1", 0), m("b", "u1", 61)]);
  assert.equal(rows[1].showTime, true);
  assert.equal(rows[0].endsRun, true);
  assert.equal(rows[1].startsRun, true);
});

test("merge dedupes by id and sorts by time", () => {
  const out = mergeMessages([m("b", "u1", 5), m("a", "u1", 1)], [m("b", "u1", 5), m("c", "u2", 3)]);
  assert.deepEqual(out.map((x) => x.id), ["a", "c", "b"]);
});
