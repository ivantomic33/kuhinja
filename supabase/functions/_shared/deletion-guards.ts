type DeletionBody = { body: unknown } | { error: "PAYLOAD_TOO_LARGE" | "INVALID_JSON" };

/** Confirmation contains one short word; enforce bytes even without Content-Length. */
export async function readDeletionBody(request: Request): Promise<DeletionBody> {
  const maxBytes = 1024;
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    return { error: "PAYLOAD_TOO_LARGE" };
  }
  if (!request.body) return { error: "INVALID_JSON" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return { error: "PAYLOAD_TOO_LARGE" };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { error: "INVALID_JSON" };
  } finally {
    reader.releaseLock();
  }
}

type RateClient = {
  rpc(name: string, params: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

/** Same distributed rate bucket as the web route; infrastructure errors deny deletion. */
export async function allowDeletionAttempt(admin: RateClient, userId: string, secret: string | undefined): Promise<boolean> {
  if (!secret || secret.trim().length < 32) return false;
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret.trim()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`delete:user\n${userId}`)));
    const keyHash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const { data, error } = await admin.rpc("auth_rate_limit_hit", {
      p_bucket: "delete:user", p_key_hash: keyHash, p_limit: 5, p_window_seconds: 900,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}
