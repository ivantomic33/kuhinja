import assert from "node:assert/strict";
import test from "node:test";
import { compactTime, dayLabel, sameDay, shortTicketId } from "../lib/support/format.ts";
import { supportHref } from "../lib/support/tickets.ts";

const ID = "3f2a9c1e-0b7d-4e55-9a10-2c4b6d8e0f12";

test("supportHref keeps the inbox page and only adds the parameters in use", () => {
  assert.equal(supportHref(), "/podrska");
  assert.equal(supportHref({ page: 2 }), "/podrska?strana=2");
  assert.equal(supportHref({ id: ID, page: 3, messages: 2 }), `/podrska?tiket=${ID}&strana=3&poruke=2`);
  assert.equal(supportHref({ compose: true }), "/podrska?novi=1");
  assert.equal(supportHref({ compose: true, page: 2 }), "/podrska?novi=1&strana=2");
  // A ticket wins over compose; message pages need a ticket.
  assert.equal(supportHref({ id: ID, compose: true }), `/podrska?tiket=${ID}`);
  assert.equal(supportHref({ messages: 4 }), "/podrska");
});

test("support dates use Belgrade calendar days", () => {
  const now = new Date("2026-12-09T10:00:00Z");
  assert.equal(compactTime("2026-12-09T08:05:00Z", now), "09:05");
  assert.equal(compactTime("2026-12-08T20:00:00Z", now), "juče");
  // 23:30 UTC on the 8th is already the 9th in Belgrade.
  assert.equal(compactTime("2026-12-08T23:30:00Z", now), "00:30");
  assert.equal(dayLabel("2026-12-09T01:00:00Z", now), "Danas");
  assert.equal(dayLabel("2026-12-08T12:00:00Z", now), "Juče");
  assert.match(dayLabel("2026-12-01T12:00:00Z", now), /^[A-ZČĆŠŽĐ].*1\. decemb/);
  assert.match(compactTime("2025-03-04T12:00:00Z", now), /2025/);
  assert.ok(sameDay("2026-12-08T23:30:00Z", "2026-12-09T10:00:00Z"));
});

test("short ticket reference comes from the real id", () => {
  assert.equal(shortTicketId(ID), "#3F2A9C");
});
