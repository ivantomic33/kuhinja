import assert from "node:assert/strict";
import test from "node:test";
import { alertChannels, alertUrl, emailContent, sameSecret, telegramText } from "../lib/admin/alert-format.ts";
import { deviceLabel, gdprFileName, pickUserIds, toggleTag } from "../lib/admin/ops-filters.ts";
import { healthLevel } from "../lib/admin/overview-filters.ts";
import { adminNavFor, canOpenAdminPage } from "../lib/admin/roles.ts";

const A = "11111111-2222-4333-8444-555555555555";
const B = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

test("alertUrl only links relative /admin paths on https or localhost", () => {
  assert.equal(alertUrl("https://treuplate.com", "/admin/tiketi?tiket=1"), "https://treuplate.com/admin/tiketi?tiket=1");
  assert.equal(alertUrl("http://localhost:3000", "/admin"), "http://localhost:3000/admin");
  assert.equal(alertUrl("http://example.com", "/admin"), null);
  assert.equal(alertUrl("https://treuplate.com", "https://evil.test/admin"), null);
  assert.equal(alertUrl("https://treuplate.com", "//evil.test/admin"), null);
  assert.equal(alertUrl("https://treuplate.com", "/administrator"), null);
  assert.equal(alertUrl(null, "/admin"), null);
});

test("telegramText escapes HTML and stays under the Telegram limit", () => {
  const text = telegramText([{ id: 1, kind: "x", title: "<b>hi</b>", body: "a & b", link: "/admin" }], "https://treuplate.com");
  assert.match(text, /&lt;b&gt;hi&lt;\/b&gt;/);
  assert.match(text, /a &amp; b/);
  assert.match(text, /href="https:\/\/treuplate.com\/admin"/);
  const many = Array.from({ length: 200 }, (_, i) => ({ id: i, kind: "x", title: "T".repeat(50), body: "B".repeat(100), link: null }));
  assert.ok(telegramText(many, null).length <= 4001);
});

test("emailContent escapes the HTML part", () => {
  const { subject, html } = emailContent([{ id: 1, kind: "x", title: "<x>", body: "y", link: null }], null);
  assert.equal(subject, "[Treuplate admin] <x>");
  assert.ok(html.includes("&lt;x&gt;"));
});

test("alertChannels needs every value of a channel", () => {
  assert.deepEqual(alertChannels({}), { telegram: false, email: false });
  assert.deepEqual(alertChannels({ ADMIN_ALERT_TELEGRAM_BOT_TOKEN: "t", ADMIN_ALERT_TELEGRAM_CHAT_ID: " " }), { telegram: false, email: false });
  assert.deepEqual(
    alertChannels({ ADMIN_ALERT_TELEGRAM_BOT_TOKEN: "t", ADMIN_ALERT_TELEGRAM_CHAT_ID: "1", RESEND_API_KEY: "k", ADMIN_ALERT_EMAIL_TO: "a@b.c", ADMIN_ALERT_EMAIL_FROM: "x@y.z" }),
    { telegram: true, email: true },
  );
});

test("sameSecret rejects short, missing and wrong secrets", async () => {
  const secret = "0123456789abcdef-long";
  assert.equal(await sameSecret(secret, secret), true);
  assert.equal(await sameSecret("wrong", secret), false);
  assert.equal(await sameSecret(null, secret), false);
  assert.equal(await sameSecret("short", "short"), false);
  assert.equal(await sameSecret(secret, undefined), false);
});

test("pickUserIds keeps unique lowercased UUIDs up to the cap", () => {
  assert.deepEqual(pickUserIds([A, A.toUpperCase(), "nope", 5, B]), [A, B]);
  assert.deepEqual(pickUserIds([A, B], 1), [A]);
});

test("toggleTag adds, removes and drops unknown tags", () => {
  assert.deepEqual(toggleTag([], "greska"), ["greska"]);
  assert.deepEqual(toggleTag(["pitanje", "x"], "naplata"), ["naplata", "pitanje"]);
  assert.deepEqual(toggleTag(["naplata"], "naplata"), []);
});

test("deviceLabel and gdprFileName", () => {
  assert.equal(deviceLabel(null), "Nepoznat uređaj");
  assert.equal(
    deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0"),
    "Edge · Windows",
  );
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17.0 Mobile Safari/604.1"), "Safari · iOS");
  assert.equal(gdprFileName(A, new Date("2026-12-02T10:00:00Z")), "gdpr-11111111-2026-12-02.json");
});

test("healthLevel grades by age and problems", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  assert.equal(healthLevel({ lastAt: null, now, warnHours: 1, badHours: 2 }), "unknown");
  assert.equal(healthLevel({ lastAt: "2026-12-02T11:30:00Z", now, warnHours: 1, badHours: 2 }), "ok");
  assert.equal(healthLevel({ lastAt: "2026-12-02T11:30:00Z", now, warnHours: 1, badHours: 2, problems: 1 }), "warn");
  assert.equal(healthLevel({ lastAt: "2026-12-02T10:30:00Z", now, warnHours: 1, badHours: 2 }), "warn");
  assert.equal(healthLevel({ lastAt: "2026-12-02T09:00:00Z", now, warnHours: 1, badHours: 2 }), "bad");
});

test("system health page is open to every admin role", () => {
  for (const role of ["owner", "support", "reader"]) {
    assert.equal(canOpenAdminPage(role, "sistem"), true);
    assert.ok(adminNavFor(role).some((item) => item.key === "sistem"));
  }
  assert.equal(canOpenAdminPage(null, "sistem"), false);
});
