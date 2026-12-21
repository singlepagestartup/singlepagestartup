export const variants = ["owner", "publication-owner"] as const;

export const publicationFileOwnerVariant =
  "publication-owner" satisfies (typeof variants)[number];
