import type { ErrorEvent, Event } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { scrubSentryEvent, scrubText, scrubUrl, sentryTracesSampleRate } from "./sentry-scrub";

describe("scrubUrl", () => {
  it("keeps the route but drops query values and fragments", () => {
    expect(scrubUrl("https://app.example.test/auth/callback?code=abc123&next=%2Fdashboard#access_token=xyz")).toBe(
      "https://app.example.test/auth/callback?code=[Filtered]&next=[Filtered]#[Filtered]",
    );
  });

  it("masks share and invite tokens in the path", () => {
    expect(scrubUrl("/r/s3cr3t-share?x=1")).toBe("/r/[token]?x=[Filtered]");
    expect(scrubUrl("https://app.example.test/invite/inv_tok")).toBe("https://app.example.test/invite/[token]");
  });
});

describe("scrubText", () => {
  it("removes emails and secrets from free text", () => {
    const text = scrubText('fetch failed GET https://db.example.test/rest/v1/profiles?email=eq.cook@example.test for cook@example.test');
    expect(text).not.toContain("cook@example.test");
    expect(text).toContain("profiles?email=[Filtered]");
  });
});

describe("scrubSentryEvent", () => {
  it("strips identifying request data, user fields and messages", () => {
    const event = {
      type: undefined,
      message: "Reset for owner@example.test failed",
      user: { id: "u1", email: "owner@example.test", ip_address: "203.0.113.7" },
      request: {
        url: "https://app.example.test/reset-password?token_hash=th&type=recovery",
        query_string: "token_hash=th&type=recovery",
        cookies: { "sb-access-token": "jwt" },
        data: { password: "hunter2" },
        headers: { Authorization: "Bearer jwt", Cookie: "sb=1", "X-Real-IP": "203.0.113.7", Referer: "https://app.example.test/r/tok?a=b", "User-Agent": "UA" },
      },
      exception: { values: [{ type: "Error", value: "Invite /invite/abc for x@example.test expired" }] },
      breadcrumbs: [{ category: "fetch", data: { url: "https://api.example.test/x?key=secret", method: "GET" } }],
    } as ErrorEvent;

    const out = scrubSentryEvent(event);
    const json = JSON.stringify(out);
    for (const secret of ["owner@example.test", "x@example.test", "203.0.113.7", "hunter2", "Bearer", "jwt", "token_hash=th", "secret", "/r/tok", "/invite/abc"]) {
      expect(json).not.toContain(secret);
    }
    expect(out.user).toEqual({ id: "u1" });
    expect(out.request?.headers).toEqual({ Referer: "https://app.example.test/r/[token]?a=[Filtered]", "User-Agent": "UA" });
    expect(out.breadcrumbs?.[0]?.data).toEqual({ url: "https://api.example.test/x?key=[Filtered]", method: "GET" });
  });

  it("scrubs span URLs and queries on transactions", () => {
    const tx = {
      type: "transaction",
      transaction: "GET /r/[token]",
      spans: [
        {
          span_id: "1",
          trace_id: "t",
          start_timestamp: 0,
          description: "GET https://db.example.test/rest/v1/profiles?email=eq.a@example.test",
          data: { "http.query": "?email=eq.a@example.test", "url.full": "https://db.example.test/rest/v1/profiles?email=eq.a@example.test" },
        },
      ],
    } as Event;
    expect(JSON.stringify(scrubSentryEvent(tx))).not.toContain("a@example.test");
  });
});

describe("sentryTracesSampleRate", () => {
  it("defaults to 10 % and accepts only values between 0 and 1", () => {
    expect(sentryTracesSampleRate(undefined)).toBe(0.1);
    expect(sentryTracesSampleRate("")).toBe(0.1);
    expect(sentryTracesSampleRate("0.25")).toBe(0.25);
    expect(sentryTracesSampleRate("0")).toBe(0);
    expect(sentryTracesSampleRate("5")).toBe(0.1);
    expect(sentryTracesSampleRate("abc")).toBe(0.1);
  });
});
