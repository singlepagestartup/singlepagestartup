export const variants = [
  "hidden",
  "default",
  "overview-with-private-content-default",
  "card",
  "publication-with-private-content",
] as const;

export const privateContentArticleVariant =
  "overview-with-private-content-default" satisfies (typeof variants)[number];

// A privately published article is created by the publication service.
export const privatePublicationArticleVariant =
  "publication-with-private-content" satisfies (typeof variants)[number];
