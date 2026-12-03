"use client";

import { useEffect, useState } from "react";

/**
 * Cycles through dish names in the hero headline (after 21st.dev "Flip Words").
 * All words share one grid cell, so the line keeps the width of the longest
 * word and nothing below jumps. Decorative: the h1 carries the full sentence
 * for assistive tech. Stays on the first word under reduced motion.
 */
export function HeroRotatingWord({
  words,
  interval = 2400,
}: {
  words: readonly string[];
  interval?: number;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setIndex((i) => (i + 1) % words.length);
    }, interval);
    return () => window.clearInterval(id);
  }, [words.length, interval]);

  return (
    <span aria-hidden="true" className="fx-rotate inline-grid justify-items-start align-baseline">
      {words.map((word, i) => (
        <span key={word} data-active={i === index ? "" : undefined} className="fx-rotate-word fx-gradient-text">
          {word}
        </span>
      ))}
    </span>
  );
}
