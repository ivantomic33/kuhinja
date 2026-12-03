import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM za Google refresh token. Ključ: GOOGLE_TOKEN_KEY = 32 bajta u base64
 * (npr. `openssl rand -base64 32`). Format: v1.<iv>.<tag>.<ciphertext> (base64url).
 * Dodatni podatak (AAD) je workspace id, pa se token ne može premestiti u drugi red.
 */

function keyFrom(base64Key: string | undefined): Buffer {
  const key = base64Key ? Buffer.from(base64Key.trim(), "base64") : Buffer.alloc(0);
  if (key.length !== 32) throw new Error("GOOGLE_TOKEN_KEY must be 32 bytes (base64).");
  return key;
}

export function encryptToken(plain: string, base64Key: string | undefined, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(base64Key), iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body].map((part) =>
    typeof part === "string" ? part : part.toString("base64url"),
  ).join(".");
}

export function decryptToken(payload: string, base64Key: string | undefined, aad: string): string {
  const [version, iv, tag, body] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Unsupported token payload.");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(base64Key), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}
