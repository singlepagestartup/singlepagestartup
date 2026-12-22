import { Badge } from "@sps/shared-ui-shadcn/badge";
export function Status({ value }: { value?: number }) {
  if (!value)
    return (
      <span
        className="inline-block w-9 text-center text-muted-foreground"
        aria-label="No status"
      >
        —
      </span>
    );
  return (
    <Badge
      variant="outline"
      className={
        "rounded-md px-1.5 py-px text-xs tabular-nums " +
        (value >= 500
          ? "border-destructive-border bg-destructive-surface text-destructive"
          : "border-border bg-muted font-medium")
      }
    >
      {value}
    </Badge>
  );
}
