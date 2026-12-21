export const variants = ["default", "hidden", "avatar", "avatar-history"];

export const profileAvatarVariant =
  "avatar" satisfies (typeof variants)[number];

export const profileAvatarHistoryVariant =
  "avatar-history" satisfies (typeof variants)[number];
