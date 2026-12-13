"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import * as sr from "@/lib/i18n/sr";
import { HeroCards } from "./HeroCards";
import type { PointerState } from "./KitchenScene";

// Three.js stays out of the landing first-load bundle: loaded on idle, desktop only.
const KitchenScene = dynamic(() => import("./KitchenScene"), { ssr: false });

function canRun3d() {
  if (!window.matchMedia("(min-width: 1024px)").matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return false;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency < 4) return false;
  if (nav.deviceMemory && nav.deviceMemory < 4) return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Hero visual: a static poster of the kitchen renders first (SSR, no CLS);
 * on capable desktops the live R3F kitchen fades in over it after idle.
 * Mobile, reduced motion and no-WebGL keep the poster.
 */
export function HeroStage() {
  const copy = sr.marketing.home;
  const stageRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0 });
  const [use3d, setUse3d] = useState(false);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!canRun3d()) return;
    const start = () => setUse3d(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 1200);
    return () => clearTimeout(id);
  }, []);

  // Pause rendering when the hero is off screen.
  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Pointer parallax for cards (CSS vars) and camera (ref read in the render loop).
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        node.style.setProperty("--px", pointer.current.x.toFixed(3));
        node.style.setProperty("--py", pointer.current.y.toFixed(3));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label={copy.sceneLabel}
      data-ready={ready || undefined}
      className="fr-stage relative aspect-[4/5] w-full sm:aspect-[6/5]"
    >
      <div className="absolute -inset-[6%] overflow-hidden rounded-[2rem]">
        <Image
          src="/landing/hero-kitchen-3d.webp"
          alt=""
          fill
          priority
          unoptimized
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="fr-stage-poster object-cover"
        />
        {use3d ? (
          <div className="fr-stage-canvas absolute inset-0">
            <KitchenScene pointer={pointer} active={visible} onReady={() => setReady(true)} />
          </div>
        ) : null}
        <div className="fr-stage-vignette pointer-events-none absolute inset-0" />
      </div>

      <HeroCards />

      <span className="fr-glass absolute left-[2%] bottom-[1%] rounded-full sm:left-auto sm:right-[2%] px-3 py-1 text-[11px] font-medium text-text-2">
        {copy.demoBadge}
      </span>
    </div>
  );
}
