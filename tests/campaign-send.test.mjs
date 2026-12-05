import assert from "node:assert/strict";
import test from "node:test";
import { sendOncePerRecipient } from "../lib/email/campaign-send.ts";

function fakeStore(failFor = new Set()) {
  const claimed = new Set();
  const mailed = [];
  return {
    mailed,
    steps: {
      claim: async ({ userId }) => (claimed.has(userId) ? false : (claimed.add(userId), true)),
      release: async ({ userId }) => claimed.delete(userId),
      send: async ({ userId }) => (failFor.has(userId) ? false : (mailed.push(userId), true)),
    },
  };
}

const people = ["a", "b", "c", "d"].map((userId) => ({ userId }));

test("a re-run after an interrupted send only mails the rest", async () => {
  const store = fakeStore();
  assert.deepEqual(await sendOncePerRecipient(people.slice(0, 2), store.steps), { sent: 2, failed: 0, skipped: 0 });
  assert.deepEqual(await sendOncePerRecipient(people, store.steps), { sent: 2, failed: 0, skipped: 2 });
  assert.deepEqual(store.mailed, ["a", "b", "c", "d"]);
});

test("a failed send is released so the next run retries it", async () => {
  const failing = new Set(["b"]);
  const store = fakeStore(failing);
  assert.deepEqual(await sendOncePerRecipient(people, store.steps), { sent: 3, failed: 1, skipped: 0 });
  failing.clear();
  assert.deepEqual(await sendOncePerRecipient(people, store.steps), { sent: 1, failed: 0, skipped: 3 });
  assert.deepEqual(store.mailed, ["a", "c", "d", "b"]);
});
