/** Pure helpers for the account detail, global search and Paddle retry (server and client safe). */

export type SearchResults = {
  users: { id: string; name: string | null; email: string | null; status: string }[];
  venues: { id: string; name: string; owner_id: string; owner: string | null }[];
  tickets: { id: string; subject: string; status: string | null; email: string | null; updated_at: string }[];
};

export type SearchItem = { key: string; group: "users" | "venues" | "tickets"; title: string; sub: string; href: string };

export const SEARCH_GROUP_LABEL: Record<SearchItem["group"], string> = {
  users: "Korisnici",
  venues: "Lokali",
  tickets: "Tiketi",
};

export const EMPTY_SEARCH: SearchResults = { users: [], venues: [], tickets: [] };

/** Normalized query: trimmed, single spaces, max 100 chars; null when too short to search. */
export function searchQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const q = value.replace(/\s+/g, " ").trim().slice(0, 100);
  return q.length >= 2 ? q : null;
}

/** Flat, keyboard-navigable list in display order. */
export function searchItems(r: SearchResults): SearchItem[] {
  return [
    ...r.users.map((u) => ({
      key: `u:${u.id}`,
      group: "users" as const,
      title: u.name ?? u.email ?? "—",
      sub: u.name && u.email ? u.email : "",
      href: `/admin/korisnici?n=${u.id}`,
    })),
    ...r.venues.map((v) => ({
      key: `v:${v.id}`,
      group: "venues" as const,
      title: v.name,
      sub: v.owner ?? "",
      href: `/admin/korisnici?n=${v.owner_id}`,
    })),
    ...r.tickets.map((t) => ({
      key: `t:${t.id}`,
      group: "tickets" as const,
      title: t.subject,
      sub: t.email ?? "",
      href: `/admin/tiketi?tiket=${t.id}#support-thread`,
    })),
  ];
}

const PADDLE_ID = /^(ctm|sub)_[a-z0-9]{10,40}$/;

/** Link into the Paddle dashboard (sandbox or live); null for anything that is not a Paddle id. */
export function paddleDashboardUrl(environment: string | null | undefined, id: string | null | undefined): string | null {
  if (!id || !PADDLE_ID.test(id)) return null;
  const host = environment === "production" ? "https://vendors.paddle.com" : "https://sandbox-vendors.paddle.com";
  return id.startsWith("ctm_") ? `${host}/customers-v2/${id}` : `${host}/subscriptions-v2/${id}`;
}

export const PADDLE_FAILURE_REASON: Record<string, string> = {
  error: "Greška pri upisu",
  invalid_payload: "Neispravan sadržaj",
  awaiting_checkout: "Čeka potvrdu kupovine",
  unauthorized_checkout: "Kupovina nije potvrđena",
};

export const PADDLE_RESOLUTION_LABEL: Record<string, string> = {
  paddle_retry: "Rešeno Paddle ponovnim slanjem",
  retried: "Ponovo obrađeno iz panela",
  dismissed: "Zanemareno",
};
