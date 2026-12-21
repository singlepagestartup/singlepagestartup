export const variants = ["default", "hidden", "access", "subscription"];

export const publicationAccessProductVariant =
  "access" satisfies (typeof variants)[number];
