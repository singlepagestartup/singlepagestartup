import { ChevronDown, type LucideIcon } from "lucide-react";
export function RecordDetails({
  id,
  label,
  icon: Icon,
  status,
  rows,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  status: string;
  rows: [string, string][];
}) {
  return (
    <details className="group min-w-0">
      <summary className="flex min-w-0 cursor-pointer list-none items-center gap-3 py-3.5 text-sm focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Icon aria-hidden size={18} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5 font-medium">
          {label}
          <span className="text-xs font-normal text-muted-foreground">
            {id}
          </span>
        </span>
        <span className="max-w-[35%] text-end text-xs font-medium text-muted-foreground">
          {status}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <dl className="mb-3 grid gap-2 rounded-xl bg-muted/50 p-3 text-sm">
        {rows.map(([key, value], i) => (
          <div
            className="flex flex-wrap justify-between gap-x-3 gap-y-1"
            key={i}
          >
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
