export type TChatSettingsOperation =
  | "detail"
  | "threads"
  | "actions"
  | "update-chat"
  | "delete-chat"
  | "members"
  | "create-thread"
  | "update-thread"
  | "delete-thread";

export type TChatHistory = "all" | "future";

export const chatHistoryTopics = [
  "social.profiles-to-chats",
  "social.profiles",
  "rbac.subjects-to-social-module-profiles",
  "rbac.subjects-to-roles",
  "rbac.roles-to-permissions",
  "rbac.permissions",
  "rbac.roles",
] as const;
