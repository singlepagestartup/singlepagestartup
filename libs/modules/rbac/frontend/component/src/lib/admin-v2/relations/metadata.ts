export const associations = {
  execution: {
    publicationId: "crm/funnel",
    currencyId: "billing/currency",
    providerConnectionId: "rbac/subjects-to-identities",
    providerIdentityId: "rbac/identity",
  },
  "roles-to-ecommerce-module-products": {
    ecommerceModuleProductId: "ecommerce/product",
  },
  "subjects-to-billing-module-payment-intents": {
    billingModulePaymentIntentId: "billing/payment-intent",
  },
  "subjects-to-notification-module-topics": {
    notificationModuleTopicId: "notification/topic",
  },
} as const;
export const endpointColumns = {
  "subjects-to-identities": ["subjectId", "identityId"],
  "executions-to-crm-module-tasks-to-stages": [
    "executionId",
    "crmModuleTaskStageId",
  ],
} as const;

// The standalone execution table is an unscoped list. Related records use the filtered SDK reader.
export const standaloneScopedReaders = ["execution"] as const;
