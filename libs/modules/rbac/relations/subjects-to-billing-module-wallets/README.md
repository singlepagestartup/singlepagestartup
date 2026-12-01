# Subject wallets

The default relation links a subject to its primary Billing wallet. Each subject has at most one default wallet, and each wallet belongs to one subject. Creating a default wallet for the first time locks the subject so concurrent operations use the same wallet.

The relation also records a display title and the RBAC Subject IDs of delegates in `delegateIds`. The `subjectId` column identifies the owner. A delegate can spend from the specified account. The owner controls delegation and currency policy. The servicing bank and Store settlement roles live in Ecommerce. Historical receipts keep the accepted Store, offer version and wallet movements for the original operation.

## Account operations through the Subject SDK

Use the signed-in Subject's ID for `api.walletAccounts({ id })` and `api.walletCommand({ id, data })`. On the server, pass the caller's bearer token in `options.headers.Authorization`. The user role has permission for the accounts endpoint. The Subject verifies the owner, delegate or Store operator for each command.

For a bank transfer, request a quote with `kind: "transfer"`, the two wallet IDs, source and target currency IDs, and a decimal string such as `quantity: "29.90"`. With `mode: "debit"` the input specifies the total to debit the sender. With `mode: "credit"` it specifies the net amount the recipient should receive. The quote returns the debit, credit, fees, expiration and bank offer version. To execute it, send `confirm` with the source wallet ID, the quote ID and an operation key. Reuse that key to recover the receipt after a lost response.

For a purchase, `checkoutOptions` returns the eligible wallets and estimated amounts. In response to the buyer selecting a wallet, send `preparePayment` with the order, currency and wallet IDs to obtain a saved quote. Display its returned terms and expiration. After the buyer confirms, send `pay` with the same IDs, the quote ID and an operation key. The checkout can display and refresh its options without creating payment quotes.

## Transfer and exchange examples

The following calls use the Subject server SDK. Pass the authenticated Subject ID and its bearer token. The amount is expressed in units of the selected currency. For example, `"29.90"` means 29 dollars and 90 cents for USD. The currency's configured precision determines the accepted fraction.

```ts
import { api } from "@sps/rbac/models/subject/sdk/server";

const options = { headers: { Authorization: `Bearer ${accessToken}` } };
const account = { id: subjectId, options };
const transfer = {
  kind: "transfer",
  walletId: checkingId,
  recipientWalletId: savingsId,
  currencyId: usdId,
  targetCurrencyId: usdId,
  offerId: transferOfferId,
  purpose: "Savings",
} as const;

const debit = await api.walletCommand({
  ...account,
  data: { operation: "quote", ...transfer, mode: "debit", quantity: "29.90" },
});
const credit = await api.walletCommand({
  ...account,
  data: { operation: "quote", ...transfer, mode: "credit", quantity: "29.90" },
});
```

With a fixed sender-paid fee of 1 USD, the debit quote takes 29.90 USD and delivers 28.90 USD. The credit quote takes 30.90 USD and delivers 29.90 USD. Both quotes name the servicing Store and accepted tariff version. The user confirms one quote. Persist the operation key with that confirmation and reuse it when retrying.

```ts
const receipt = await api.walletCommand({
  ...account,
  data: { operation: "confirm", walletId: checkingId, quoteId: credit.id, operationKey },
});
```

For RUB and a token, publish a one-off service SKU at the bank for the registered pair. The customer requests `kind: "exchange"`, supplies the same multicurrency wallet on both sides, the two distinct currency IDs, and the offer ID. The quote returns the entered `quantity`, its `mode`, the principal `sourceAmount` and `targetAmount`, and the final `debit` and `credit`. Confirming returns both `receiptId` and `orderId`. Use `priceHistory` with the Store and offer IDs and either `at` or the time range `from`, `to` to look up that bank's published prices. Use `candles` to read a Billing observation series.
