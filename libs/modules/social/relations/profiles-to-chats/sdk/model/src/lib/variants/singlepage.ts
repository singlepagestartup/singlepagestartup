export const variants = [
  "default",
  "hidden",
  "invited",
  "telegram-personal-ai-agent",
  "telegram-system-agent",
] as const;

export const INVITED_CHAT_MEMBER_VARIANT =
  "invited" satisfies (typeof variants)[number];
