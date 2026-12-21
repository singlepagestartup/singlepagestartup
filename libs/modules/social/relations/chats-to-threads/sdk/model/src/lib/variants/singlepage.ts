export const variants = [
  "default",
  "hidden",
  "order-support",
  "custom",
  "telegram",
] as const;

export const ORDER_SUPPORT_THREAD_VARIANT =
  "order-support" satisfies (typeof variants)[number];
