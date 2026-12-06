/**
 * Upload guard: require a declared Content-Length at or under `maxBytes`.
 * Node's HTTP parser stops the body at the declared length, so a request that
 * passes this check cannot make `request.formData()` buffer more than `maxBytes`.
 * Chunked bodies (no Content-Length) are refused; browsers always send a length for FormData.
 */
export function uploadTooLarge(request: Request, maxBytes: number): boolean {
  const raw = request.headers.get("content-length");
  if (!raw || !/^\d+$/.test(raw)) return true;
  return Number(raw) > maxBytes;
}

export class RequestBodyTooLarge extends Error {}

/** Bound the actual stream too: proxies and chunked requests may omit a length. */
export async function readBodyText(request: Request, maxBytes: number): Promise<string> {
  const declared = request.headers.get("content-length");
  if (declared && /^\d+$/.test(declared) && Number(declared) > maxBytes) {
    void request.body?.cancel().catch(() => undefined);
    throw new RequestBodyTooLarge("Request body too large");
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw new RequestBodyTooLarge("Request body too large");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
