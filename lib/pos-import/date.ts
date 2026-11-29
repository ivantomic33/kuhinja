import { belgradeDateString } from "@/lib/waste/period";

const TZ = "Europe/Belgrade";

/** Yesterday's calendar date in Europe/Belgrade as YYYY-MM-DD. */
export function belgradeYesterday(instant: Date = new Date()): string {
  // Walk back ~26–30h then format — safer than UTC day math near midnight.
  const probe = new Date(instant.getTime() - 24 * 60 * 60 * 1000);
  let ymd = belgradeDateString(probe);
  const today = belgradeDateString(instant);
  // If DST / edge left us on today, step further back.
  if (ymd === today) {
    ymd = belgradeDateString(new Date(instant.getTime() - 36 * 60 * 60 * 1000));
  }
  // If we jumped two days (rare), step forward once from probe chain.
  // Prefer exact calendar yesterday via formatter parts.
  return previousBelgradeDate(today);
}

function previousBelgradeDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d!));
  utc.setUTCDate(utc.getUTCDate() - 1);
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Format YYYY-MM-DD → dd.mm.yyyy. */
export function formatSaleDateDisplay(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) return ymd;
  return `${d}.${m}.${y}.`;
}

/** Parse dd.mm.yyyy. / dd.mm.yyyy / yyyy-mm-dd → YYYY-MM-DD or null. */
export function parseSaleDateInput(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) return validateYmd(iso[1]!, iso[2]!, iso[3]!);

  const sr = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/.exec(s);
  if (sr) {
    return validateYmd(sr[3]!, sr[2]!, sr[1]!);
  }
  return null;
}

function validateYmd(y: string, m: string, d: string): string | null {
  const yi = Number(y);
  const mi = Number(m);
  const di = Number(d);
  if (!Number.isInteger(yi) || !Number.isInteger(mi) || !Number.isInteger(di)) {
    return null;
  }
  if (mi < 1 || mi > 12 || di < 1 || di > 31) return null;
  const dt = new Date(Date.UTC(yi, mi - 1, di));
  if (
    dt.getUTCFullYear() !== yi ||
    dt.getUTCMonth() !== mi - 1 ||
    dt.getUTCDate() !== di
  ) {
    return null;
  }
  return `${y.padStart(4, "0")}-${String(mi).padStart(2, "0")}-${String(di).padStart(2, "0")}`;
}

/** Try to pull a date from a free-text cell. */
export function coerceCellDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = parseSaleDateInput(trimmed);
  if (direct) return direct;

  // Excel serial sometimes stringified — skip non-dates.
  const asNum = Number(trimmed);
  if (Number.isFinite(asNum) && asNum > 20000 && asNum < 80000) {
    // Excel epoch 1899-12-30
    const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(asNum) * 86400000);
    return belgradeDateString(utc);
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return belgradeDateString(new Date(parsed));
  }
  return null;
}

/** Guess sale date from file name tokens. */
export function detectDateFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.[^.]+$/, "");
  const iso = /(\d{4})[_-](\d{2})[_-](\d{2})/.exec(base);
  if (iso) return validateYmd(iso[1]!, iso[2]!, iso[3]!);
  const sr = /(\d{2})[.](\d{2})[.](\d{4})/.exec(base);
  if (sr) return validateYmd(sr[3]!, sr[2]!, sr[1]!);
  return null;
}

export function belgradeToday(instant: Date = new Date()): string {
  return belgradeDateString(instant);
}

/** Keep TZ constant exported for tests. */
export const POS_IMPORT_TZ = TZ;
