export const variants = ["default", "hidden", "publication"] as const;

export const publicationArticleOwnerVariant =
  "publication" satisfies (typeof variants)[number];
