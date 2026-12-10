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
