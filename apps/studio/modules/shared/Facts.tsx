import type { ReactNode } from "react";
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid min-w-0 divide-y divide-border text-sm">
      {rows
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([key, v], i) => (
          <div
            key={i}
            className="grid min-w-0 grid-cols-[minmax(0,0.88fr)_minmax(0,1.2fr)] items-baseline gap-3 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]"
          >
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="whitespace-pre-line text-right font-medium">{v}</dd>
          </div>
        ))}
    </dl>
  );
}
