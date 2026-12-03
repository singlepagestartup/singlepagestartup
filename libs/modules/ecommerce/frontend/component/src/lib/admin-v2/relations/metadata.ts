export const associations = {
  order: {
    subscriptionPeriodInvoiceId: "billing/invoice",
    subscriptionSourceOrderId: "ecommerce/order",
    subscriptionSourceInvoiceId: "billing/invoice",
  },
} as const;
export const endpointColumns = {
  "orders-to-products-to-orders-to-products": ["parentLineId", "childLineId"],
  "offers-to-offers": ["sourceOfferId", "targetOfferId"],
} as const;
