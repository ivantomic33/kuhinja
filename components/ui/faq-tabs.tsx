"use client";

import { useId, useState, type ComponentPropsWithoutRef } from "react";
import { AnimatePresence, m } from "framer-motion";
import { LazyDomMotion } from "./LazyDomMotion";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type FAQEntry = {
  question: string;
  answer: string;
};

type FAQProps = ComponentPropsWithoutRef<"section"> & {
  headingAs?: "h1" | "h2";
  title?: string;
  subtitle?: string;
  categories: Readonly<Record<string, string>>;
  faqData: Readonly<Record<string, readonly FAQEntry[]>>;
};

export function FAQ({
  headingAs: Heading = "h2",
  title = "FAQs",
  subtitle = "Frequently Asked Questions",
  categories,
  faqData,
  className,
  ...props
}: FAQProps) {
  const headingId = useId();
  const questionHeading = Heading === "h1" ? "h2" : "h3";
  const categoryEntries = Object.entries(categories);
  const [selectedCategory, setSelectedCategory] = useState(categoryEntries[0]?.[0]);
  const selected = categoryEntries.find(([key]) => key === selectedCategory)?.[0]
    ?? categoryEntries[0]?.[0];

  return (
    <LazyDomMotion>
      <section
        aria-labelledby={headingId}
        className={cn("relative overflow-hidden bg-background px-4 py-12 text-text", className)}
        {...props}
      >
        <div className="relative z-10 flex flex-col items-center text-center">
          <span className="mb-8 bg-linear-to-r from-accent to-accent/60 bg-clip-text font-medium text-transparent">
            {subtitle}
          </span>
          <Heading id={headingId} className="mb-8 text-5xl font-bold">{title}</Heading>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[350px] left-1/2 -z-10 h-[500px] w-[600px] -translate-x-1/2 rounded-full bg-linear-to-r from-accent/10 to-accent/5 blur-3xl"
          />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-4">
          {categoryEntries.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={selected === key}
              onClick={() => setSelectedCategory(key)}
              className={cn(
                "focus-ring relative max-w-full overflow-hidden rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-500",
                selected === key
                  ? "border-accent text-text-on-accent"
                  : "border-border bg-transparent text-muted hover:text-text",
              )}
            >
              <span className="relative z-10">{label}</span>
              <AnimatePresence initial={false}>
                {selected === key && (
                  <m.span
                    aria-hidden="true"
                    initial={{ y: "100%" }}
                    animate={{ y: "0%" }}
                    exit={{ y: "100%" }}
                    transition={{ duration: 0.5, ease: "backIn" }}
                    className="absolute inset-0 bg-linear-to-r from-accent to-accent/80"
                  />
                )}
              </AnimatePresence>
            </button>
          ))}
        </div>

        <div className="mx-auto mt-12 max-w-3xl">
          <AnimatePresence initial={false} mode="wait">
            {selected !== undefined && (
              <m.div
                key={selected}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.5, ease: "backIn" }}
                className="space-y-4"
              >
                {faqData[selected]?.map((entry, index) => (
                  <FAQItem key={index} {...entry} headingAs={questionHeading} />
                ))}
              </m.div>
            )}
          </AnimatePresence>
          {/* Other tabs stay in the HTML (hidden) so crawlers see every question, not just the first tab. */}
          {categoryEntries.filter(([key]) => key !== selected).map(([key]) => (
            <div key={key} hidden className="space-y-4">
              {faqData[key]?.map((entry, index) => (
                <FAQItem key={index} {...entry} headingAs={questionHeading} />
              ))}
            </div>
          ))}
        </div>
      </section>
    </LazyDomMotion>
  );
}

function FAQItem({ question, answer, headingAs: QuestionHeading }: FAQEntry & { headingAs: "h2" | "h3" }) {
  const [isOpen, setIsOpen] = useState(false);
  const answerId = useId();

  return (
    <div
      className={cn(
        "rounded-xl border border-border transition-colors",
        isOpen ? "bg-surface" : "bg-(--card)",
      )}
    >
      <QuestionHeading className="m-0 text-base font-normal">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={answerId}
          onClick={() => setIsOpen((open) => !open)}
          className="focus-ring flex w-full items-center justify-between gap-4 rounded-xl p-4 text-left"
        >
          <span className={cn("text-lg font-medium transition-colors", isOpen ? "text-text" : "text-muted")}>
            {question}
          </span>
          <m.span aria-hidden="true" animate={{ rotate: isOpen ? 45 : 0 }} transition={{ duration: 0.2 }}>
            <Plus className={cn("size-5 transition-colors", isOpen ? "text-text" : "text-muted")} />
          </m.span>
        </button>
      </QuestionHeading>
      <m.div
        id={answerId}
        aria-hidden={!isOpen}
        initial={false}
        animate={{ height: isOpen ? "auto" : 0, marginBottom: isOpen ? 16 : 0 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="overflow-hidden px-4"
      >
        <p className="text-muted">{answer}</p>
      </m.div>
    </div>
  );
}
