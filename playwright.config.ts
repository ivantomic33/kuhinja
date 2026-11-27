import { defineConfig } from "@playwright/test";

const appUrl = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  use: { baseURL: appUrl, browserName: "chromium" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1",
    url: appUrl,
    timeout: 120_000,
    env: { NEXT_PUBLIC_SITE_URL: appUrl },
  },
});
