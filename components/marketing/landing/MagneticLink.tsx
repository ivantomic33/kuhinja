"use client";

import Link from "next/link";
import { useRef, type ComponentProps, type PointerEvent } from "react";

const PULL = 0.22;

/** Link that leans toward the cursor on hover (desktop, motion allowed). */
export function MagneticLink(props: ComponentProps<typeof Link>) {
  const ref = useRef<HTMLAnchorElement>(null);

  const onPointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    props.onPointerMove?.(event);
    const node = ref.current;
    if (!node || event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = node.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) * PULL;
    const y = (event.clientY - rect.top - rect.height / 2) * PULL;
    node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  };

  const onPointerLeave = (event: PointerEvent<HTMLAnchorElement>) => {
    props.onPointerLeave?.(event);
    if (ref.current) ref.current.style.translate = "";
  };

  return <Link {...props} ref={ref} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} />;
}
