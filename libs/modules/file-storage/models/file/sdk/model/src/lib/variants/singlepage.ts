export const publicPublicationImageVariant = "publication-inline-image";

export const defaultSocialModulePersonalAssistantVariant =
  "default-social-module-personal-assistant";

export const variants = [
  "hidden",
  "default",
  publicPublicationImageVariant,
  "generate-template-opengraph-image-default",
  "generate-template-ecommerce-order-receipt-default",
  "generate-template-ecommerce-product-attachment-default",
  "generate-template-social-module-message-attachment-start",
  defaultSocialModulePersonalAssistantVariant,
  "publication-protected",
];

export const privatePublicationFileVariant =
  "publication-protected" satisfies (typeof variants)[number];
