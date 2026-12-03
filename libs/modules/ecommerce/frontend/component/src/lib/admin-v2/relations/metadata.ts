export const associations = {
  order: {
    subscriptionPeriodInvoiceId: "billing/invoice",
    subscriptionSourceOrderId: "ecommerce/order",
    subscriptionSourceInvoiceId: "billing/invoice",
  },
} as const;
export const endpointColumns = {
  "offers-to-offers": ["sourceOfferId", "targetOfferId"],
  "order-quotes-to-billing-module-transactions": ["quoteId", "transactionId"],
} as const;
