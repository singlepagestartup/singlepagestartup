export const variants = ["default", "hidden", "private"] as const;

export const privateArticleWidgetPlacementVariant =
  "private" satisfies (typeof variants)[number];
