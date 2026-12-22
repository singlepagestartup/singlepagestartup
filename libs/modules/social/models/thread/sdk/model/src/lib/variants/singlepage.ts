export const variants = [
  "hidden",
  "closed",
  "support",
  "chat-sidebar-item",
  "default",
  "custom",
  "telegram",
];

export const CLOSED_THREAD_VARIANT =
  "closed" satisfies (typeof variants)[number];

export const SUPPORT_THREAD_VARIANT =
  "support" satisfies (typeof variants)[number];
