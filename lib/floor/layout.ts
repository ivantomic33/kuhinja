/**
 * Stolovi: floor plan geometry shared by the editor, the server action and
 * (later) the guest page. Units are centimetres; x/y is the table centre.
 */

import type { StatusTone } from "@/components/ui/Chip";

export const FLOOR_SHAPES = ["round", "square", "rect"] as const;
export type FloorShape = (typeof FLOOR_SHAPES)[number];

export const FLOOR_SEATS = [2, 4, 6, 8] as const;
export type FloorSeats = (typeof FLOOR_SEATS)[number];

export const FLOOR_ZONES = ["sala", "terasa"] as const;
export type FloorZone = (typeof FLOOR_ZONES)[number];

/** Default hall for a workspace that has not set its own size. */
export const HALL = { width: 1000, height: 600 } as const;
/** Hall side in cm (3–50 m; floor_tables x/y allow up to 5000). */
export const HALL_MIN = 300;
export const HALL_MAX = 5000;
export const MAX_ITEMS = 300;
export const GRID = 10;
export const MAX_TABLES = 200;
export const TABLE_NAME_MAX = 40;

export type FloorTable = {
  /** null until the first save. */
  id: string | null;
  name: string;
  shape: FloorShape;
  seats: FloorSeats;
  x: number;
  y: number;
  rotation: number;
  zone: FloorZone;
};

/** Row as stored in public.floor_tables (extra columns ignored). */
export type FloorTableRow = Omit<FloorTable, "id"> & { id: string };

export function toFloorTable(row: FloorTableRow): FloorTable {
  return {
    id: row.id,
    name: row.name,
    shape: row.shape,
    seats: row.seats,
    x: row.x,
    y: row.y,
    rotation: row.rotation,
    zone: row.zone,
  };
}

const CHAIR_GAP = 22;

/** Table footprint (unrotated). Round tables use w = h = diameter. */
export function tableSize(shape: FloorShape, seats: FloorSeats): { w: number; h: number } {
  if (shape === "round") {
    const d = 60 + seats * 10;
    return { w: d, h: d };
  }
  if (shape === "square") {
    const side = seats <= 4 ? 60 + seats * 8 : 60 + seats * 10;
    return { w: side, h: side };
  }
  return { w: Math.max(1, seats / 2) * 60 + 20, h: 80 };
}

/** Chairs per side [top, bottom, left, right] for square and rect tables. */
function sideCounts(shape: Exclude<FloorShape, "round">, seats: FloorSeats): [number, number, number, number] {
  if (shape === "rect") return [seats / 2, seats / 2, 0, 0];
  if (seats === 2) return [1, 1, 0, 0];
  if (seats === 4) return [1, 1, 1, 1];
  if (seats === 6) return [2, 2, 1, 1];
  return [2, 2, 2, 2];
}

/** Chair centres relative to the table centre (unrotated). */
export function chairPositions(shape: FloorShape, seats: FloorSeats): { x: number; y: number }[] {
  const { w, h } = tableSize(shape, seats);
  if (shape === "round") {
    const r = w / 2 + CHAIR_GAP;
    return Array.from({ length: seats }, (_, i) => {
      const a = (2 * Math.PI * i) / seats - Math.PI / 2;
      return { x: Math.round(r * Math.cos(a)), y: Math.round(r * Math.sin(a)) };
    });
  }
  const [top, bottom, left, right] = sideCounts(shape, seats);
  const along = (n: number, len: number) => Array.from({ length: n }, (_, i) => -len / 2 + (len * (i + 0.5)) / n);
  return [
    ...along(top, w).map((x) => ({ x, y: -h / 2 - CHAIR_GAP })),
    ...along(bottom, w).map((x) => ({ x, y: h / 2 + CHAIR_GAP })),
    ...along(left, h).map((y) => ({ x: -w / 2 - CHAIR_GAP, y })),
    ...along(right, h).map((y) => ({ x: w / 2 + CHAIR_GAP, y })),
  ];
}

export const snap = (value: number) => Math.round(value / GRID) * GRID;

export type HallSize = { width: number; height: number };

/** Keep the centre inside the hall, on the grid. */
export function clampToHall(x: number, y: number, hall: HallSize = HALL): { x: number; y: number } {
  return {
    x: Math.min(hall.width, Math.max(0, snap(x))),
    y: Math.min(hall.height, Math.max(0, snap(y))),
  };
}

export const normalizeRotation = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

/** "T" + one more than the highest existing "T<n>". */
export function nextTableName(tables: readonly Pick<FloorTable, "name">[]): string {
  const max = tables.reduce((top, t) => {
    const n = /^T(\d+)$/i.exec(t.name.trim())?.[1];
    return n ? Math.max(top, Number(n)) : top;
  }, 0);
  return `T${max + 1}`;
}

/** First name used twice (case-insensitive, trimmed), or null. */
export function duplicateTableName(tables: readonly Pick<FloorTable, "name">[]): string | null {
  const seen = new Set<string>();
  for (const t of tables) {
    const key = t.name.trim().toLocaleLowerCase("sr");
    if (seen.has(key)) return t.name.trim();
    seen.add(key);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Room: hall size plus fixed elements (walls, doors, bar, kitchen...).
// ---------------------------------------------------------------------------

export const FLOOR_ITEM_KINDS = ["wall", "door", "window", "bar", "counter", "kitchen", "wc", "terrace", "plant"] as const;
export type FloorItemKind = (typeof FLOOR_ITEM_KINDS)[number];

/** Label and default footprint (cm) per element. */
export const FLOOR_ITEMS: Record<FloorItemKind, { label: string; w: number; h: number }> = {
  wall: { label: "Zid", w: 300, h: 12 },
  door: { label: "Vrata", w: 100, h: 14 },
  window: { label: "Prozor", w: 150, h: 14 },
  bar: { label: "Šank", w: 300, h: 60 },
  counter: { label: "Pult / kasa", w: 180, h: 70 },
  kitchen: { label: "Kuhinja", w: 400, h: 300 },
  wc: { label: "Toalet", w: 200, h: 200 },
  terrace: { label: "Terasa", w: 500, h: 300 },
  plant: { label: "Biljka", w: 50, h: 50 },
};
export const ITEM_SIZE_MIN = 10;

/** x/y is the centre, w/h the unrotated footprint, all in cm. */
export type FloorItem = { kind: FloorItemKind; x: number; y: number; w: number; h: number; rotation: number };
export type FloorRoom = HallSize & { items: FloorItem[] };

const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** floor_plans row (or null) → room. Bad values fall back to defaults, bad items are dropped. */
export function toFloorRoom(row: { width?: unknown; height?: unknown; items?: unknown } | null): FloorRoom {
  const width = int(row?.width, HALL_MIN, HALL_MAX) ?? HALL.width;
  const height = int(row?.height, HALL_MIN, HALL_MAX) ?? HALL.height;
  const raw = Array.isArray(row?.items) ? (row.items as unknown[]).slice(0, MAX_ITEMS) : [];
  const items = raw.flatMap((it): FloorItem[] => {
    const o = (it ?? {}) as Record<string, unknown>;
    const kind = FLOOR_ITEM_KINDS.find((k) => k === o.kind);
    const x = int(o.x, 0, width);
    const y = int(o.y, 0, height);
    const w = int(o.w, ITEM_SIZE_MIN, HALL_MAX);
    const h = int(o.h, ITEM_SIZE_MIN, HALL_MAX);
    const rotation = int(o.rotation, 0, 359);
    return kind && x !== null && y !== null && w !== null && h !== null && rotation !== null
      ? [{ kind, x, y, w, h, rotation }]
      : [];
  });
  return { width, height, items };
}

// ---------------------------------------------------------------------------
// Reservations: public table status and the menu shown to guests.
// ---------------------------------------------------------------------------

export const TABLE_STATUSES = ["free", "pending", "reserved", "unavailable"] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];
export const TABLE_STATUS_LABEL: Record<TableStatus, string> = {
  free: "Slobodan",
  pending: "Čeka potvrdu",
  reserved: "Rezervisan",
  unavailable: "Nije slobodan",
};
export const TABLE_STATUS_DOT: Record<TableStatus, string> = {
  free: "bg-[#3fa45b]",
  pending: "bg-[#e0a526]",
  reserved: "bg-[#d9483b]",
  unavailable: "bg-[#7a7672]",
};
export const TABLE_STATUS_TONE: Record<TableStatus, StatusTone> = {
  free: "ok",
  pending: "warn",
  reserved: "bad",
  unavailable: "neutral",
};

export const RESERVATION_STATUSES = ["pending", "confirmed", "rejected", "done", "cancelled"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];
export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  pending: "Čeka potvrdu",
  confirmed: "Potvrđena",
  rejected: "Odbijena",
  done: "Završena",
  cancelled: "Otkazana",
};

/** Same range as floor_plans.reservation_minutes and create_table_reservation. */
export const RESERVATION_MINUTES_MIN = 60;
export const RESERVATION_MINUTES_MAX = 240;
export const RESERVATION_DAYS_AHEAD = 90;
export const RESERVATION_GUESTS_MAX = 50;

/** Reservation times are venue wall-clock time; all venues are in Serbia. */
const VENUE_TZ = "Europe/Belgrade";

export const formatSlot = (iso: string) =>
  new Date(iso).toLocaleString("sr-Latn", { dateStyle: "medium", timeStyle: "short", timeZone: VENUE_TZ });

const wallClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: VENUE_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** ISO instant → venue `<input type=date>` / `<input type=time>` values. Same on server and browser. */
export function toSlotInput(iso: string): { date: string; time: string } {
  const p = Object.fromEntries(wallClock.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Venue date + time inputs → ISO instant, or null if they don't parse. */
export function fromSlotInput(date: string, time: string): string | null {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(asUtc)) return null;
  const wall = toSlotInput(new Date(asUtc).toISOString());
  const offset = Date.parse(`${wall.date}T${wall.time}:00Z`) - asUtc;
  return new Date(asUtc - offset).toISOString();
}

/** Default slot: the next full half hour. */
export const nextSlot = (now = Date.now()) => new Date(Math.ceil((now + 1) / 1_800_000) * 1_800_000).toISOString();

export const MENU_MAX_ITEMS = 200;
export const MENU_NAME_MAX = 80;
export const MENU_PRICE_MAX = 1_000_000;
export type MenuItem = { name: string; price: number };

/** venue_menus.items (or anything) → menu; bad entries are dropped. */
export function toMenu(raw: unknown): MenuItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MENU_MAX_ITEMS).flatMap((it): MenuItem[] => {
    const o = (it ?? {}) as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim().slice(0, MENU_NAME_MAX) : "";
    const price = typeof o.price === "number" && Number.isFinite(o.price) && o.price >= 0 && o.price <= MENU_PRICE_MAX ? o.price : null;
    return name && price !== null ? [{ name, price }] : [];
  });
}

export const ADDRESS_MAX = 200;
export type VenueLocation = { address: string; lat: number; lng: number };

/** venue_locations row / RPC json → location, or null when missing or out of range. */
export function toLocation(raw: unknown): VenueLocation | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const address = typeof o.address === "string" ? o.address.trim().slice(0, ADDRESS_MAX) : "";
  const lat = Number(o.lat);
  const lng = Number(o.lng);
  if (!address || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { address, lat, lng };
}

/** "44.8125, 20.4612" (as Google Maps copies it) → coordinates, or null. */
export function parseCoords(text: string): { lat: number; lng: number } | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** Keyless OpenStreetMap embed centred on the point (CSP frame-src allows openstreetmap.org). */
export function osmEmbedUrl({ lat, lng }: { lat: number; lng: number }, span = 0.006): string {
  const bbox = [lng - span, lat - span / 2, lng + span, lat + span / 2].map((n) => n.toFixed(5)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik`;
}

export const directionsUrl = ({ lat, lng }: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
