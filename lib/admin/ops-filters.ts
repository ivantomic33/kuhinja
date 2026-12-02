/** Constants and pure helpers for admin ops (bulk actions, tickets, GDPR). Server and client safe. */

export const BULK_MAX = 50;
/** Auth sends one email per address; keep a batch small (Auth email rate limits). */
export const BULK_RESEND_MAX = 20;
export const EXTEND_DAYS = [7, 30, 90, 365] as const;
export type ExtendDays = (typeof EXTEND_DAYS)[number];

export const TICKET_TAGS = ["naplata", "greska", "pitanje"] as const;
export type TicketTag = (typeof TICKET_TAGS)[number];
export const TICKET_TAG_LABEL: Record<TicketTag, string> = {
  naplata: "Naplata",
  greska: "Greška",
  pitanje: "Pitanje",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Unique, valid ids from a FormData/getAll list, capped. */
export function pickUserIds(values: unknown[], max = BULK_MAX): string[] {
  const out: string[] = [];
  for (const v of values) {
    if (typeof v !== "string" || !UUID.test(v)) continue;
    const id = v.toLowerCase();
    if (out.includes(id)) continue;
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

export function toggleTag(tags: readonly string[], tag: TicketTag): TicketTag[] {
  const clean = tags.filter((t): t is TicketTag => (TICKET_TAGS as readonly string[]).includes(t));
  return clean.includes(tag) ? clean.filter((t) => t !== tag) : [...clean, tag].sort();
}

export function gdprFileName(userId: string, now: Date): string {
  return `gdpr-${userId.slice(0, 8)}-${now.toISOString().slice(0, 10)}.json`;
}

/** Short device label from a user agent (no parsing library, just the common cases). */
export function deviceLabel(ua: string | null | undefined): string {
  if (!ua) return "Nepoznat uređaj";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  if (browser && os) return `${browser} · ${os}`;
  return browser ?? os ?? ua.slice(0, 40);
}
