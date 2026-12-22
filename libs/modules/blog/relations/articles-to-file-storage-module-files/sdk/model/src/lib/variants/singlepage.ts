export const variants = [
  "default",
  "private",
  "hidden",
  "inline-image",
  "guide-cover",
] as const;

export const publicationInlineImagePlacementVariant =
  "inline-image" satisfies (typeof variants)[number];
