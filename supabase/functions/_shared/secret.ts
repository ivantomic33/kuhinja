// Constant-time comparison for shared secrets (scheduler headers, etc.).
// Both values are hashed first, so the loop always runs over 32 bytes and the
// time taken reveals neither the matching prefix nor the secret's length.

const encoder = new TextEncoder();
export const MIN_SECRET_LENGTH = 32;

export async function secretsMatch(
  provided: string | null | undefined,
  expected: string | null | undefined,
): Promise<boolean> {
  // A short configured secret is guessable: treat it as unset (same idea as lib/admin/alert-format.ts).
  if (!provided || !expected || expected.length < MIN_SECRET_LENGTH) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}
