import { publicationPrivateMaterialVariant } from "@sps/shared-utils";

export const publicationPrivateDownloadVariant =
  "publication-private-download" as const;
export const variants = [
  "default",
  "inline-download",
  "private",
  "hidden",
  "inline-image",
  "inline-video",
  "guide-cover",
  publicationPrivateMaterialVariant,
  publicationPrivateDownloadVariant,
] as const;

export const privateArticleFileVariants = [
  "private",
  publicationPrivateMaterialVariant,
  publicationPrivateDownloadVariant,
] as const;

export function isPrivateArticleFileVariant(variant: string) {
  return privateArticleFileVariants.some((value) => value === variant);
}

export const publicationInlineImagePlacementVariant =
  "inline-image" satisfies (typeof variants)[number];

export const publicationInlineVideoPlacementVariant =
  "inline-video" satisfies (typeof variants)[number];

export const publicationInlineDownloadPlacementVariant =
  "inline-download" satisfies (typeof variants)[number];
