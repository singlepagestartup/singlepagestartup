const focus = " focus-visible:outline-2 focus-visible:outline-offset-2";
const action =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50" +
  focus;
export const styles = {
  panel: "min-w-0 rounded-2xl border border-border bg-card p-5",
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base font-normal" +
    focus,
  primary:
    action +
    " bg-primary text-primary-foreground hover:brightness-95 active:brightness-90",
  secondary:
    action + " border border-input bg-card hover:bg-muted active:bg-muted",
  row:
    "flex min-h-11 w-full items-center gap-3 rounded-xl p-2 text-start hover:bg-muted active:bg-muted" +
    focus,
};
