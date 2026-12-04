export const associations = {
  "payment-intent": { checkoutCurrencyId: "billing/currency" },
  wallet: {
    allowedCurrencyIds: {
      target: "billing/currency",
      label: "Allowed currencies",
      many: true,
    },
  },
} as const;
export const endpointColumns = {
  "transactions-to-transactions": [
    "sourceTransactionId",
    "targetTransactionId",
  ],
} as const;
