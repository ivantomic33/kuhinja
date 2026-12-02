import { inflateRaw } from "node:zlib";
import { promisify } from "node:util";

const inflateRawAsync = promisify(inflateRaw);

/** A real Excel workbook has tens of parts; thousands means a crafted archive. */
export const XLSX_MAX_ENTRIES = 2000;
/** Total bytes all parts may inflate to (a 5 MB upload of dense sheet XML stays far below this). */
export const XLSX_MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

export class XlsxArchiveError extends Error {
  readonly code = "XLSX_ARCHIVE_REJECTED" as const;
  constructor(reason: string) {
    super(`Rejected .xlsx archive: ${reason}`);
    this.name = "XlsxArchiveError";
  }
}

const SIG_EOCD = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const EOCD_SIZE = 22;
const CENTRAL_SIZE = 46;
const LOCAL_SIZE = 30;
const MAX_COMMENT = 0xffff;
const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;

type Limits = { maxEntries: number; maxUncompressedBytes: number };

function findEndOfCentralDirectory(view: DataView): number {
  const last = view.byteLength - EOCD_SIZE;
  const first = Math.max(0, last - MAX_COMMENT);
  // Search backwards like JSZip does, so both agree on which record is used.
  for (let i = last; i >= first; i--) {
    if (view.getUint32(i, true) === SIG_EOCD) return i;
  }
  return -1;
}

/**
 * Zip-bomb guard for .xlsx uploads, run before exceljs/JSZip inflate the whole
 * archive into memory. Walks the central directory the same way JSZip does and
 * actually inflates every entry with a hard output cap (declared sizes can lie),
 * so the decompressed total, entry count, encryption and ZIP64 are bounded.
 */
export async function assertSafeXlsxArchive(
  bytes: Uint8Array,
  limits: Limits = { maxEntries: XLSX_MAX_ENTRIES, maxUncompressedBytes: XLSX_MAX_UNCOMPRESSED_BYTES },
): Promise<void> {
  if (bytes.byteLength < EOCD_SIZE) throw new XlsxArchiveError("not a zip archive");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const eocd = findEndOfCentralDirectory(view);
  if (eocd < 0) throw new XlsxArchiveError("not a zip archive");

  const diskNumber = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const declaredEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (diskNumber !== 0 || centralDisk !== 0) throw new XlsxArchiveError("multi-disk archive");
  if (declaredEntries === U16_MAX || centralSize === U32_MAX || centralOffset === U32_MAX) {
    throw new XlsxArchiveError("zip64 archive");
  }
  if (declaredEntries > limits.maxEntries) throw new XlsxArchiveError("too many entries");
  if (centralOffset + centralSize > eocd) throw new XlsxArchiveError("central directory out of bounds");

  let pos = centralOffset;
  let entries = 0;
  let inflated = 0;
  const centralEnd = centralOffset + centralSize;

  while (pos + 4 <= centralEnd && view.getUint32(pos, true) === SIG_CENTRAL) {
    if (pos + CENTRAL_SIZE > centralEnd) throw new XlsxArchiveError("truncated central directory");
    entries += 1;
    if (entries > limits.maxEntries) throw new XlsxArchiveError("too many entries");

    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    pos += CENTRAL_SIZE + nameLength + extraLength + commentLength;
    if (pos > centralEnd) throw new XlsxArchiveError("truncated central directory");

    if (flags & 0x1) throw new XlsxArchiveError("encrypted entry");
    if (compressedSize === U32_MAX || uncompressedSize === U32_MAX || localOffset === U32_MAX) {
      throw new XlsxArchiveError("zip64 entry");
    }
    if (uncompressedSize > limits.maxUncompressedBytes - inflated) {
      throw new XlsxArchiveError("uncompressed size over limit");
    }

    if (localOffset + LOCAL_SIZE > bytes.byteLength || view.getUint32(localOffset, true) !== SIG_LOCAL) {
      throw new XlsxArchiveError("bad local header");
    }
    const dataStart =
      localOffset + LOCAL_SIZE + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.byteLength) throw new XlsxArchiveError("entry data out of bounds");

    const remaining = limits.maxUncompressedBytes - inflated;
    if (method === 0) {
      inflated += compressedSize;
    } else if (method === 8) {
      let out: Buffer;
      try {
        out = await inflateRawAsync(bytes.subarray(dataStart, dataEnd), { maxOutputLength: Math.max(1, remaining) });
      } catch (error) {
        const tooBig = (error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" || error instanceof RangeError;
        throw new XlsxArchiveError(tooBig ? "uncompressed size over limit" : "corrupt deflate stream");
      }
      inflated += out.byteLength;
    } else {
      throw new XlsxArchiveError("unsupported compression method");
    }
    if (inflated > limits.maxUncompressedBytes) throw new XlsxArchiveError("uncompressed size over limit");
  }

  if (entries === 0) throw new XlsxArchiveError("empty archive");
  if (entries !== declaredEntries) throw new XlsxArchiveError("entry count mismatch");
}
