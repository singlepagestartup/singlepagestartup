export const variants = [
  "default",
  "hidden",
  "provider-connection",
  "provider-connection-history",
] as const;

export const providerIdentityRelationVariants = [
  "provider-connection",
  "provider-connection-history",
] as const satisfies readonly (typeof variants)[number][];
