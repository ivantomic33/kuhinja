"use client";

import { useEffect, useState } from "react";

/**
 * Cycles through dish names in the hero headline (after 21st.dev "Flip Words").
 * All words share one grid cell, so the line keeps the width of the longest
 * word and nothing below jumps. Only the first word is real text, so the h1
 * reads as one sentence for crawlers and screen readers; the others are drawn
 * from data-word by CSS. Stays on the first word under reduced motion.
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
    <span className="fx-rotate inline-grid justify-items-start align-baseline">
      {words.map((word, i) =>
        i === 0 ? (
          <span key={word} data-active={i === index ? "" : undefined} className="fx-rotate-word fx-gradient-text">
            {word}
          </span>
        ) : (
          <span
            key={word}
            aria-hidden="true"
            data-word={word}
            data-active={i === index ? "" : undefined}
            className="fx-rotate-word fx-rotate-alt fx-gradient-text"
          />
        ),
      )}
    </span>
  );
}
