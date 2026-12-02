// @vitest-environment jsdom
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MarkRepliesRead } from "@/components/support/TicketForms";
import { useSupportUnread } from "@/components/support/useSupportUnread";

const { getSupportUnreadCount, markSupportRepliesRead, channel, removeChannel, refresh, route } = vi.hoisted(() => ({
  getSupportUnreadCount: vi.fn(),
  markSupportRepliesRead: vi.fn(),
  channel: { on: vi.fn(), subscribe: vi.fn() },
  removeChannel: vi.fn(),
  refresh: vi.fn(),
  route: { pathname: "/dashboard" },
}));
const router = { refresh };
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname, useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ channel: () => channel, removeChannel }),
}));
vi.mock("@/lib/support/actions", () => ({ getSupportUnreadCount, markSupportRepliesRead }));

beforeEach(() => {
  vi.resetAllMocks();
  route.pathname = "/dashboard";
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});
afterEach(() => vi.unstubAllGlobals());

it("updates unread count on an owned ticket event and after reading a reply", async () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  getSupportUnreadCount.mockResolvedValue(0);
  const { result, rerender, unmount } = renderHook(() => useSupportUnread(userId));
  await waitFor(() => expect(getSupportUnreadCount).toHaveBeenCalledOnce());
  const update = channel.on.mock.calls.find(([, spec]) => spec.event === "UPDATE");
  expect(update?.[1]).toMatchObject({ filter: `user_id=eq.${userId}`, table: "support_tickets" });
  getSupportUnreadCount.mockResolvedValue(1);
  await act(async () => update?.[2]());
  expect(result.current).toBe(1);
  expect(refresh).not.toHaveBeenCalled();

  route.pathname = "/podrska";
  rerender();
  await act(async () => update?.[2]());
  expect(refresh).toHaveBeenCalledOnce();
  getSupportUnreadCount.mockResolvedValue(0);
  await act(async () => window.dispatchEvent(new Event("support-replies-read")));
  expect(result.current).toBe(0);
  unmount();
  expect(removeChannel).toHaveBeenCalledWith(channel);
});

it("keeps off-screen replies unread until they are visible", async () => {
  const observed: Element[] = [];
  let notify: (entries: Pick<IntersectionObserverEntry, "target" | "isIntersecting">[]) => void = () => {};
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof notify) { notify = callback; }
    observe(element: Element) { observed.push(element); }
    disconnect() {}
  });
  markSupportRepliesRead.mockResolvedValue({ data: { ok: true } });
  const view = render(createElement("div", null,
    createElement("p", { id: "support-reply-first", "data-support-reply": "first" }, "Prva poruka"),
    createElement("p", { id: "support-reply-second", "data-support-reply": "second" }, "Druga poruka"),
    createElement(MarkRepliesRead, { ticketId: "ticket", messageIds: ["first", "second"] }),
  ));
  try {
    expect(markSupportRepliesRead).not.toHaveBeenCalled();
    expect(observed).toHaveLength(2);
    await act(async () => notify([
      { target: observed[0], isIntersecting: true },
      { target: observed[1], isIntersecting: false },
    ]));
    expect(markSupportRepliesRead).toHaveBeenCalledExactlyOnceWith({ ticketId: "ticket", messageIds: ["first"] });
  } finally {
    view.unmount();
  }
});
