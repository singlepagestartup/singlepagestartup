export const associations = {
  "payment-intent": { checkoutCurrencyId: "billing/currency" },
  transaction: { currencyId: "billing/currency" },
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
    "settlementTransactionId",
    "reservationTransactionId",
  ],
} as const;
