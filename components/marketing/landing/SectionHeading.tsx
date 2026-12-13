import { cn } from "@/lib/utils/cn";

type SectionHeadingProps = {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  align?: "center" | "left";
  className?: string;
};

export function SectionHeading({ id, eyebrow, title, subtitle, align = "center", className }: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col", align === "center" ? "items-center text-center" : "items-start", className)}>
      <p className="fr-eyebrow">{eyebrow}</p>
      <h2 id={id} className="fr-h2 mt-5 max-w-3xl">
        {title}
      </h2>
      {subtitle ? <p className="mt-4 max-w-2xl text-base leading-relaxed text-text-2 sm:text-lg">{subtitle}</p> : null}
    </div>
  );
}
