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
