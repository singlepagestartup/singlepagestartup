import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
const focus =
  " focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
export const styles = {
  panel: "min-w-0 rounded-2xl border border-border bg-card p-5",
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base font-normal" +
    focus,
  primary: twMerge(settingsFormStyles.primary, "px-4"),
  secondary: twMerge(settingsFormStyles.secondary, "px-4"),
  danger: twMerge(settingsFormStyles.danger, "px-4"),
  close: twMerge(settingsFormStyles.secondary, "size-11 p-0"),
  row:
    "flex min-h-11 w-full items-center gap-3 rounded-xl p-2 text-start transition-colors hover:bg-muted active:bg-border focus-visible:bg-muted motion-reduce:transition-none" +
    focus,
};
