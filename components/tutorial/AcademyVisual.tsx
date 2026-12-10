import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { tutorialCopy as copy, type TutorialVisual } from "@/content/tutorial";

/** Lesson preview: a real screen with demo data, or a diagram built only from the lesson's own steps. */
export function AcademyVisual({ visual }: { visual: TutorialVisual }) {
  if (visual.kind === "screen") {
    return (
      <figure className="ac-visual">
        <div className="ac-visual-frame is-screen">
          <Image
            src={visual.src}
            width={visual.width}
            height={visual.height}
            alt={visual.alt}
            sizes="(min-width: 1440px) 720px, (min-width: 1024px) 60vw, 100vw"
          />
        </div>
        <figcaption>{copy.screenCaption}</figcaption>
      </figure>
    );
  }

  return (
    <figure className="ac-visual">
      <div className="ac-visual-frame is-diagram">
        <p className="ac-diagram-title">{visual.title}</p>
        {visual.kind === "flow" ? (
          <ol className="ac-diagram-flow">
            {visual.nodes.map((node, i) => (
              <li key={node.label}>
                <span className="ac-diagram-n" aria-hidden="true">{i + 1}</span>
                <span className="ac-diagram-text">
                  <b>{node.label}</b>
                  <small>{node.hint}</small>
                </span>
                {i < visual.nodes.length - 1 ? <ChevronRight aria-hidden="true" className="ac-diagram-arrow" /> : null}
              </li>
            ))}
          </ol>
        ) : (
          <ul className="ac-diagram-tiles">
            {visual.tiles.map((tile) => (
              <li key={tile.label}>
                <b>{tile.label}</b>
                <span>{tile.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <figcaption>{copy.diagramCaption}</figcaption>
    </figure>
  );
}
