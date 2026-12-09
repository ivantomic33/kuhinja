import test from "node:test";
import assert from "node:assert/strict";
import { avatarUrl, sniffAvatarType, squareCrop } from "../lib/profile/avatar.ts";

test("sniffAvatarType trusts magic bytes, not names", () => {
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(sniffAvatarType(webp), "image/webp");
  assert.equal(sniffAvatarType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffAvatarType(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null); // PNG never reaches the bucket
  assert.equal(sniffAvatarType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(sniffAvatarType(new Uint8Array([])), null);
});

test("squareCrop centers the largest square", () => {
  assert.deepEqual(squareCrop(400, 300), { sx: 50, sy: 0, side: 300 });
  assert.deepEqual(squareCrop(300, 500), { sx: 0, sy: 100, side: 300 });
  assert.deepEqual(squareCrop(256, 256), { sx: 0, sy: 0, side: 256 });
});

test("avatarUrl needs a version and points at the user's folder", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co/";
  assert.equal(avatarUrl("u1", null), null);
  assert.equal(avatarUrl("u1", 0), null);
  assert.equal(avatarUrl("u1", 42), "https://x.supabase.co/storage/v1/object/public/avatars/u1/avatar?v=42");
});
