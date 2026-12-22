import type { ISkeletonProps } from "./interface";
export function Skeleton({
  variant,
  className = "",
  rows = 3,
}: ISkeletonProps) {
  const table = /(?:table|list)/.test(variant ?? "");
  const form = /(?:form|create|update|settings|authentication|checkout)/.test(
    variant ?? "",
  );
  const image = /(?:avatar|image|cover|asset|preview|card|gallery)/.test(
    variant ?? "",
  );
  const detailed = !table && !form;
  const count = Number.isFinite(rows)
    ? Math.min(12, Math.max(1, Math.floor(rows)))
    : 3;
  const layout = detailed
    ? "document"
    : image
      ? "image"
      : table
        ? "list"
        : form
          ? "form"
          : "card";
  return (
    <section
      role="status"
      aria-busy="true"
      aria-label="Loading source"
      data-module="knowledge"
      data-model="source"
      data-variant={variant}
      data-skeleton-layout={layout}
      className={
        "min-w-0 w-full space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6 " +
        className
      }
    >
      <span className="sr-only">Loading source…</span>
      <div
        aria-hidden="true"
        data-skeleton-entity="single"
        className="space-y-4"
      >
        <div className="h-5 w-2/5 rounded bg-muted motion-safe:animate-pulse" />
        {detailed ? (
          <div className="space-y-4">
            <div className="h-40 w-full rounded-xl border border-border bg-muted motion-safe:animate-pulse" />
            <div className="flex gap-3">
              <div className="h-16 w-1/3 rounded-lg bg-muted motion-safe:animate-pulse" />
              <div className="h-16 w-1/3 rounded-lg bg-muted motion-safe:animate-pulse" />
            </div>
          </div>
        ) : image ? (
          <div className="space-y-4">
            <div className="aspect-square w-full rounded-xl bg-muted motion-safe:animate-pulse" />
            <div className="h-6 w-3/4 rounded bg-muted motion-safe:animate-pulse" />
            <div className="h-4 w-full rounded bg-muted motion-safe:animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        ) : (
          <div className={table ? "divide-y divide-border" : "space-y-4"}>
            {Array.from({ length: table || form ? count : 1 }, (_, index) => (
              <div
                key={index}
                className={table ? "flex items-center gap-4 py-3" : "space-y-3"}
              >
                <div
                  className={
                    "shrink-0 rounded-lg bg-muted motion-safe:animate-pulse " +
                    (table ? "size-10" : "h-4 w-1/3")
                  }
                />
                <div className="w-full space-y-2">
                  <div className="h-3 w-4/5 rounded bg-muted motion-safe:animate-pulse" />
                  <div className="h-3 w-3/5 rounded bg-muted motion-safe:animate-pulse" />
                </div>
                {form && (
                  <div className="h-10 w-full rounded-lg bg-muted motion-safe:animate-pulse" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
