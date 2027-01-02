const control =
  "w-full min-w-0 rounded-xl border border-border bg-card text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

const action =
  "inline-flex max-w-full cursor-pointer items-center justify-center gap-2 whitespace-normal text-sm font-semibold transition-[color,background-color,border-color,filter] duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

const button = `${action} min-h-11 w-auto min-w-11 rounded-xl border px-5 py-2 [&>svg]:size-4`;

export const settingsFormStyles = {
  panel:
    "min-w-0 rounded-2xl border border-border bg-card p-5 text-foreground sm:p-6",
  title: "text-xl font-semibold leading-7 tracking-normal",
  description: "mt-2 text-sm leading-6 text-muted-foreground",
  label: "grid min-w-0 gap-3 text-sm font-semibold",
  field: `${control} min-h-12 px-4 py-2`,
  textarea: `${control} min-h-32 p-4`,
  actions: "mt-6 flex flex-wrap items-center justify-end gap-3",
  button,
  primary: `${button} border-transparent bg-primary text-primary-foreground not-disabled:hover:brightness-95 not-disabled:active:brightness-90 [&>svg]:opacity-75`,
  secondary: `${button} border-border bg-card text-foreground not-disabled:hover:bg-muted not-disabled:hover:border-muted-foreground/45 not-disabled:active:bg-border [&>svg]:text-muted-foreground`,
  plain: `${action} min-h-6 w-fit rounded-sm p-0 text-muted-foreground underline-offset-4 not-disabled:hover:text-foreground not-disabled:hover:underline focus-visible:underline not-disabled:active:decoration-2 pointer-coarse:min-h-11 [&>svg]:size-3.5`,
  danger: `${button} border-destructive/30 bg-destructive/5 text-destructive not-disabled:hover:bg-destructive not-disabled:hover:text-destructive-foreground focus-visible:bg-destructive focus-visible:text-destructive-foreground focus-visible:outline-destructive not-disabled:active:brightness-90`,
} as const;
