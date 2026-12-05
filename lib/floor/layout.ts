/**
 * Stolovi: floor plan geometry shared by the editor, the server action and
 * (later) the guest page. Units are centimetres; x/y is the table centre.
 */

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

export const TABLE_STATUSES = ["free", "reserved", "unavailable"] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];
export const TABLE_STATUS_LABEL: Record<TableStatus, string> = {
  free: "Slobodan",
  reserved: "Rezervisan",
  unavailable: "Nije slobodan",
};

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
