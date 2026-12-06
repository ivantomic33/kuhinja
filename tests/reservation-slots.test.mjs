import assert from "node:assert/strict";
import test from "node:test";
import { fromSlotInput, nextSlot, toSlotInput } from "../lib/floor/layout.ts";
import { reserveSchema } from "../lib/floor/reservation-schema.ts";

test("venue date/time inputs round-trip through Belgrade time, summer and winter", () => {
  assert.equal(fromSlotInput("2027-07-10", "19:30"), "2027-07-10T17:30:00.000Z");
  assert.equal(fromSlotInput("2027-01-10", "19:30"), "2027-01-10T18:30:00.000Z");
  assert.deepEqual(toSlotInput("2027-07-10T17:30:00.000Z"), { date: "2027-07-10", time: "19:30" });
  assert.deepEqual(toSlotInput("2027-01-10T23:30:00.000Z"), { date: "2027-01-11", time: "00:30" });
  assert.equal(fromSlotInput("", "19:30"), null);
});

test("next slot is the following half hour", () => {
  assert.equal(nextSlot(Date.parse("2027-01-10T18:00:00Z")), "2027-01-10T18:30:00.000Z");
  assert.equal(nextSlot(Date.parse("2027-01-10T18:10:00Z")), "2027-01-10T18:30:00.000Z");
});

const base = {
  tableId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  email: "gost@example.com",
  phone: "+381 64 123 4567",
  startsAt: new Date(Date.now() + 86_400_000).toISOString(),
  guests: 4,
};

test("reserve schema accepts a future slot and a sane party size", () => {
  assert.equal(reserveSchema.safeParse(base).success, true);
});

test("reserve schema rejects past, too far ahead, bad time and bad party size", () => {
  const bad = [
    { startsAt: new Date(Date.now() - 60_000).toISOString() },
    { startsAt: new Date(Date.now() + 91 * 86_400_000).toISOString() },
    { startsAt: "sutra u 8" },
    { guests: 0 },
    { guests: 51 },
    { guests: 2.5 },
  ];
  for (const patch of bad) assert.equal(reserveSchema.safeParse({ ...base, ...patch }).success, false, JSON.stringify(patch));
});
