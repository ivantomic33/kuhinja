import assert from "node:assert/strict";
import test from "node:test";
import { uploadTooLarge } from "../lib/security/body-size.ts";

const req = (length) =>
  new Request("http://localhost/", { method: "POST", headers: length == null ? {} : { "content-length": length } });

test("uploads need a declared Content-Length at or under the limit", () => {
  assert.equal(uploadTooLarge(req("100"), 100), false);
  assert.equal(uploadTooLarge(req("101"), 100), true);
  assert.equal(uploadTooLarge(req(null), 100), true);
  assert.equal(uploadTooLarge(req("-1"), 100), true);
  assert.equal(uploadTooLarge(req("1e3"), 100000), true);
});
