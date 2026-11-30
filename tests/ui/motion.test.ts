/** @vitest-environment jsdom */
import { createElement, createRef, useContext } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { AnimatePresence, MotionConfigContext } from "framer-motion";
import { beforeEach, expect, it, vi } from "vitest";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { KpiCard } from "@/components/ui/KpiCard";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

const route = vi.hoisted(() => ({ path: "/recipes" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));

function motionPreference(reduced: boolean) {
  window.matchMedia = (query) => Object.assign(new EventTarget(), {
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
  }) as MediaQueryList;
}

beforeEach(() => motionPreference(true));

it("applies the user motion policy and renders the reduced-motion card and button without transforms", () => {
  function Policy() {
    return createElement("span", {}, useContext(MotionConfigContext).reducedMotion);
  }

  const trigger = createRef<HTMLButtonElement>();
  const view = render(createElement(MotionProvider, { children: [
    createElement(Policy, { key: "policy" }),
    createElement(KpiCard, { key: "card", label: "Recepti", value: 3 }),
    createElement(PrimaryButton, { key: "button", ref: trigger, children: "Dodaj" }),
    createElement(PrimaryButton, { key: "loading", loading: true }),
  ] }));
  try {
    expect(view.getByText("user")).toBeTruthy();
    const card = view.getByRole("article");
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    fireEvent.pointerDown(trigger.current!);
    expect(card.style.transform).toMatch(/^(none)?$/);
    expect(trigger.current?.style.transform).toMatch(/^(none)?$/);
    expect((view.getByRole("button", { name: "Sačekajte…" }) as HTMLButtonElement).disabled).toBe(true);
  } finally {
    view.unmount();
  }
});

it("returns focus on Escape and removes a conditionally rendered sheet in reduced motion", async () => {
  const onClose = vi.fn();
  function screen(open: boolean) {
    return createElement(MotionProvider, { children: [
      createElement("button", { key: "trigger" }, "Otvori"),
      createElement(AnimatePresence, { key: "presence" },
        open && createElement(BottomSheet, { open, onClose, title: "Uredi recept", children: "Sadržaj" })),
    ] });
  }
  const view = render(screen(false));
  try {
    const trigger = view.getByRole("button", { name: "Otvori" });
    trigger.focus();
    view.rerender(screen(true));
    const dialog = view.getByRole("dialog", { name: "Uredi recept" });
    await waitFor(() => expect(document.activeElement).toBe(dialog));
    expect(dialog.style.opacity).not.toBe("0");
    expect(dialog.style.transform).toMatch(/^(none)?$/);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
    view.rerender(screen(false));
    expect(document.activeElement).toBe(trigger);
    await waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
  } finally {
    view.unmount();
  }
});

it("cancels page entrance hints during rapid route changes", () => {
  motionPreference(false);
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  const screen = () => createElement(MotionProvider, {
    children: createElement("main", null, "Unutrašnji sadržaj"),
  });
  const view = render(screen());
  try {
    Object.defineProperty(view.getByRole("main"), "animate", { value: animate });
    for (const path of ["/dashboard", "/recipes", "/trebovanje", "/purchase-orders", "/shift", "/settings"]) {
      route.path = path;
      view.rerender(screen());
    }
    expect(animate).toHaveBeenCalledTimes(6);
    expect(cancel).toHaveBeenCalledTimes(5);
    expect(animate.mock.calls[0]).toEqual([[{ opacity: 0.96 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }]);
  } finally {
    view.unmount();
  }
  expect(cancel).toHaveBeenCalledTimes(6);
});

it("keeps the confirm action disabled while saving", () => {
  const view = render(createElement(ConfirmSheet, {
    open: true, onClose: vi.fn(), onConfirm: vi.fn(), title: "Potvrdi", loading: true,
  }));
  try {
    const action = view.getByRole("button", { name: "Sačekajte…" }) as HTMLButtonElement;
    expect(action.disabled).toBe(true);
    expect(action.getAttribute("aria-busy")).toBe("true");
  } finally {
    view.unmount();
  }
});

it("lets a conditional sheet finish its exit while removing it from keyboard and pointer interaction", async () => {
  motionPreference(false);
  const onClose = vi.fn();
  const screen = (open: boolean) => createElement(AnimatePresence, null,
    open && createElement(BottomSheet, { open, onClose, title: "Podešavanja", children: "Sadržaj" }));
  const view = render(screen(true));
  try {
    const dialog = view.getByRole("dialog");
    expect(dialog.style.opacity).toBe("0");
    await waitFor(() => expect(dialog.style.opacity).toBe("1"));
    view.rerender(screen(false));
    expect(dialog.isConnected).toBe(true);
    expect(dialog.closest("[inert]")).toBeTruthy();
    expect(view.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(dialog.isConnected).toBe(false));
  } finally {
    view.unmount();
  }
});
