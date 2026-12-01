/** Last opened Smena template (§8: /shift redirect). Not sensitive: a template id. */
export const SHIFT_TEMPLATE_COOKIE = "tp_shift_template";

/** Cookie template when it is still visible to the user, else the first by name. */
export function pickShiftTemplate(
  templates: ReadonlyArray<{ id: string; name: string }>,
  cookieValue: string | null,
): string | null {
  if (templates.length === 0) return null;
  if (cookieValue && templates.some((t) => t.id === cookieValue)) return cookieValue;
  const sorted = [...templates].sort((a, b) => a.name.localeCompare(b.name, "sr"));
  return sorted[0].id;
}

const DAY_NAMES = ["Nedelja", "Ponedeljak", "Utorak", "Sreda", "Četvrtak", "Petak", "Subota"];

/** "Utorak, 01.12.2026." in Europe/Belgrade. */
export function todayLead(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return `${DAY_NAMES[wd < 0 ? 0 : wd]}, ${get("day")}.${get("month")}.${get("year")}.`;
}

/** "HH:mm" in Europe/Belgrade for an ISO timestamp; "" when invalid. */
export function belgradeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("sr-Latn-RS", {
    timeZone: "Europe/Belgrade",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** Current hour (0–23) in Europe/Belgrade. */
export function belgradeHour(now: Date): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(h) || 0;
}
