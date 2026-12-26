export const variants = [
  "default",
  "hidden",
  "private",
  "inline-slider",
] as const;

export const privateArticleWidgetPlacementVariant =
  "private" satisfies (typeof variants)[number];

export const publicationSliderPlacementVariant =
  "inline-slider" satisfies (typeof variants)[number];
