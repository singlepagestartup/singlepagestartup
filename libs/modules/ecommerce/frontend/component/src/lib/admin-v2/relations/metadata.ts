export const associations = {
  order: {
    subscriptionPeriodInvoiceId: "billing/invoice",
    subscriptionSourceOrderId: "ecommerce/order",
    subscriptionSourceInvoiceId: "billing/invoice",
  },
} as const;
export const endpointColumns = {
  "orders-to-products-to-orders-to-products": ["parentLineId", "childLineId"],
  "stores-to-products-to-stores-to-products": [
    "sourceStoresToProductsId",
    "targetStoresToProductsId",
  ],
} as const;

// These association tables provide inspection; the generic editor is disabled.
export const relationForms = {
  "categories-to-website-builder-module-widgets": false,
} as const;
