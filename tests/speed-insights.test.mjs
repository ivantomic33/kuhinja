import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const loadTs = require("./helpers/load-ts.cjs");

const { redactVital } = loadTs("components/layout/SpeedInsights.tsx", {
  "@vercel/speed-insights/next": { SpeedInsights: () => null },
});

test("Speed Insights reports only the route pattern, never path or query secrets", () => {
  assert.deepEqual(
    redactVital({ type: "vital", url: "https://foodrino.example/invite/s3cr3t?code=abc#x", route: "/invite/[token]" }),
    { type: "vital", url: "https://foodrino.example/invite/[token]", route: "/invite/[token]" },
  );
  assert.equal(redactVital({ type: "vital", url: "https://foodrino.example/r/s3cr3t" }), null);
});
