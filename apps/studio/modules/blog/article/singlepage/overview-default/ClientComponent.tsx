"use client";
import type { IContentsProps } from "./interface";

export function Contents({ sections }: IContentsProps) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-sm font-semibold">In this guide</h2>
      <nav aria-label="In this guide" className="mt-3 grid gap-1">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            onClick={({ currentTarget }) => {
              const headings = currentTarget
                .closest("article")
                ?.querySelectorAll<HTMLElement>("h2,h3,h4,h5");
              const heading = Array.from(headings ?? []).find(
                (node) => node.textContent?.trim() === section.title,
              );
              if (!heading) return;
              heading.tabIndex = -1;
              heading.scrollIntoView({ block: "start" });
              heading.focus({ preventScroll: true });
            }}
            className="rounded-lg py-1 text-left text-sm leading-6 text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted-foreground"
          >
            {section.title}
          </button>
        ))}
      </nav>
    </section>
  );
}
