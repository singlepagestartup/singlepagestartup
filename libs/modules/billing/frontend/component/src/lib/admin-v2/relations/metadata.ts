export const associations = {
  "payment-intent": { checkoutCurrencyId: "billing/currency" },
} as const;
export const endpointColumns = {
  "transactions-to-transactions": [
    "sourceTransactionId",
    "targetTransactionId",
  ],
} as const;
