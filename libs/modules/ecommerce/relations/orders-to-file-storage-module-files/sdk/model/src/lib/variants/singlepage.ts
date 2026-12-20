export const variants = [
  "default",
  "attachment-default",
  "result-preview",
  "result-original",
  "receipt-default",
  "receipt-private",
  "receipt-template",
  "hidden",
] as const;

export const editableOrderFileVariants = [
  "default",
  "attachment-default",
  "hidden",
] as const satisfies readonly (typeof variants)[number][];
