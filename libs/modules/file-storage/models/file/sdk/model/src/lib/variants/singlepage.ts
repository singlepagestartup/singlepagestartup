export const variants = [
  "hidden",
  "default",
  "publication-inline-image",
  "generate-template-opengraph-image-default",
  "generate-template-ecommerce-order-receipt-default",
  "generate-template-ecommerce-product-attachment-default",
  "generate-template-social-module-message-attachment-start",
  "default-social-module-personal-assistant",
  "publication-protected",
];

export const privatePublicationFileVariant =
  "publication-protected" satisfies (typeof variants)[number];

export const publicPublicationImageVariant =
  "publication-inline-image" satisfies (typeof variants)[number];

export const defaultSocialModulePersonalAssistantVariant =
  "default-social-module-personal-assistant" satisfies (typeof variants)[number];
