/** Profile photo: shared limits, public URL and file sniffing (client + server). */

export const AVATAR_BUCKET = "avatars";
/** The original the user picks (before compression). */
export const AVATAR_MAX_INPUT_BYTES = 1024 * 1024;
/** The compressed file the server accepts — matches the bucket's file_size_limit. */
export const AVATAR_MAX_UPLOAD_BYTES = 256 * 1024;
/** Square edge in px; 2× the largest avatar shown (settings, 96 px). */
export const AVATAR_SIZE = 256;
export const AVATAR_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type AvatarType = "image/webp" | "image/jpeg";

/** Storage path is fixed per user, so a re-upload overwrites instead of piling up files. */
export function avatarPath(userId: string): string {
  return `${userId}/avatar`;
}

/** Public URL; `version` (upload time) busts browser/CDN caches after a change. */
export function avatarUrl(userId: string, version: number | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base || !version) return null;
  return `${base}/storage/v1/object/public/${AVATAR_BUCKET}/${avatarPath(userId)}?v=${version}`;
}

/** Trust boundary: decide the type from magic bytes, never from the client's claimed MIME. */
export function sniffAvatarType(bytes: Uint8Array): AvatarType | null {
  if (bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 // RIFF
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp"; // WEBP
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

/** Center crop of a `w × h` source to the largest square (cover). */
export function squareCrop(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2), side };
}
