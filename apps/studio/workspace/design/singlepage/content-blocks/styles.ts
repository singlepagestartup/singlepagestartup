import { kit } from "../interface-kit/primitives";

export const blockStyles = {
  panel: `@container/block ${kit.card} text-[var(--workspace-brand-foreground)] [overflow-wrap:anywhere] sm:p-6 md:p-8`,
  description: `mt-2 max-w-prose text-sm leading-[22px] ${kit.muted}`,
  onDark: "focus-visible:outline-[var(--workspace-brand-focus-inverse)]",
} as const;
