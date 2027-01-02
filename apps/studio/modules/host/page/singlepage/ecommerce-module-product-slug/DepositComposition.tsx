import { useEffect, useRef, useState, type ReactNode } from "react";
import manifest from "./page.manifest.json";

interface Part {
  id: string;
  href: string;
  relations: string[];
}

// Follow the rendered placements so hidden variants and unrelated products
// from the shared page manifest never appear in the deposit inspector.
function inspect(root: HTMLElement) {
  const parts = new Map<string, Part>();
  const widget = root.querySelector<HTMLElement>(
    '[data-variant="subject-me-ecommerce-module-deposit-find"]',
  );
  if (!widget) return [];
  for (const element of [
    widget,
    ...widget.querySelectorAll<HTMLElement>("[data-model][data-variant]"),
  ]) {
    const { module, model, variant } = element.dataset;
    const id = [module, model, variant].join(".");
    if (parts.has(id) || !manifest.blocks.some((block) => block.id === id))
      continue;
    const relations: string[] = [];
    let parent = element.parentElement;
    while (parent?.dataset.relation) {
      relations.unshift(parent.dataset.relation);
      parent = parent.parentElement;
    }
    parts.set(id, {
      id,
      href: `/?path=/story/modules-${module}-models-${model}-singlepage-${variant}--default`,
      relations,
    });
  }
  return [...parts.values()];
}

export function DepositComposition({
  show,
  children,
}: {
  show?: boolean;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [parts, setParts] = useState<Part[]>([]);
  useEffect(() => {
    if (show && root.current) setParts(inspect(root.current));
  }, [show, children]);
  return (
    <>
      {show && parts.length > 0 && (
        <nav
          aria-label="Deposit composition"
          className="mx-auto max-w-6xl px-4 py-6 sm:px-8"
        >
          <h2 className="text-lg font-semibold">Deposit composition</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">
            Each link opens the default story for that model variant. The second
            column lists its relations.
          </p>
          <div className="divide-y divide-border rounded-2xl border border-border bg-card px-4 text-sm [overflow-wrap:anywhere]">
            {parts.map(({ id, href, relations }) => (
              <div key={id} className="grid gap-1 py-3 md:grid-cols-2 md:gap-4">
                <a
                  className="font-medium underline underline-offset-4"
                  href={href}
                  target="_top"
                >
                  {id}
                </a>
                <span className="text-muted-foreground">
                  {relations.length
                    ? relations.join(" → ")
                    : "Direct composition"}
                </span>
              </div>
            ))}
          </div>
        </nav>
      )}
      <div ref={root}>{children}</div>
    </>
  );
}
