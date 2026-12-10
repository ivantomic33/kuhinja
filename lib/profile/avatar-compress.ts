"use client";

import { AVATAR_INPUT_TYPES, AVATAR_MAX_INPUT_BYTES, AVATAR_MAX_UPLOAD_BYTES, AVATAR_SIZE, squareCrop } from "./avatar";

export class AvatarInputError extends Error {}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Shrinks the picked photo before upload: center square crop → 256 px →
 * WebP (JPEG where the browser can't encode WebP), stepping quality down
 * until it fits. A 1 MB phone photo usually ends up around 15–30 KB.
 */
export async function compressAvatar(file: File): Promise<Blob> {
  if (!(AVATAR_INPUT_TYPES as readonly string[]).includes(file.type)) {
    throw new AvatarInputError("Izaberi JPG, PNG ili WebP sliku.");
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) throw new AvatarInputError("Slika je veća od 1 MB.");

  let bitmap: ImageBitmap;
  try {
    // Honors EXIF rotation, so phone portraits don't come out sideways.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new AvatarInputError("Slika ne može da se otvori. Probaj drugu.");
  }
  const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height);
  const size = Math.min(AVATAR_SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new AvatarInputError("Pregledač ne može da obradi sliku.");
  ctx.imageSmoothingQuality = "high";
  // Flatten transparent PNGs onto white (JPEG fallback has no alpha).
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();

  for (const quality of [0.8, 0.65, 0.5]) {
    let blob = await encode(canvas, "image/webp", quality);
    // Old Safari silently returns PNG for an unsupported type.
    if (blob?.type !== "image/webp") blob = await encode(canvas, "image/jpeg", quality);
    if (blob && blob.size <= AVATAR_MAX_UPLOAD_BYTES) return blob;
  }
  throw new AvatarInputError("Slika ne može dovoljno da se smanji. Probaj drugu.");
}
