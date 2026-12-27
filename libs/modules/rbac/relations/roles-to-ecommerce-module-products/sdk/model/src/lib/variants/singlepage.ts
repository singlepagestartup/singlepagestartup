export const variants = [
  "default",
  "hidden",
  "permanent",
  "publication",
] as const;

export const publicationRoleVariant =
  "publication" satisfies (typeof variants)[number];
