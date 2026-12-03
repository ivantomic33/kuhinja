/**
 * Steam rising behind the hero (after 21st.dev "Background Paths"): thin
 * S-curves drawn bottom to top, each with a short glowing segment that drifts
 * upward. Pure SVG + CSS; static and faint under reduced motion.
 */
const COUNT = 14;

function steamPath(i: number) {
  // Spread the columns across the canvas, alternating the sway direction.
  const x = 70 + i * 62;
  const sway = (i % 2 ? 1 : -1) * (36 + (i % 4) * 10);
  const top = 40 + (i % 3) * 30;
  return `M${x} 620C${x + sway} 520 ${x - sway} 430 ${x} 330S${x + sway * 0.8} 150 ${x + sway * 0.3} ${top}`;
}

const paths = Array.from({ length: COUNT }, (_, i) => steamPath(i));

export function SteamPaths({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`fx-steam pointer-events-none ${className}`}
      viewBox="0 0 1000 620"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <g className="fx-steam-base">
        {paths.map((d) => (
          <path key={d} d={d} pathLength={1} />
        ))}
      </g>
      <g className="fx-steam-glow">
        {paths.map((d) => (
          <path key={d} d={d} pathLength={1} />
        ))}
      </g>
    </svg>
  );
}
