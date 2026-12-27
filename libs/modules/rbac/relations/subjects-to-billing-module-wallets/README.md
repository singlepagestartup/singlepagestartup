# Subject wallets

The default relation links a subject to its primary Billing wallet. Each subject has at most one default wallet, and each wallet belongs to one subject. Creating a default wallet for the first time locks the subject so concurrent operations use the same wallet.

The relation stores a personal account's display title. A historical link to a Store account's creator conveys no personal access, even if its settlement assignment has ended or was archived. A bank's `servicing` assignment alone leaves the wallet personal. See [Store wallet assignments](../../../ecommerce/relations/stores-to-billing-module-wallets/README.md) for shared access.

For an assigned agent, the shop owner can set a USD payout account in the employee’s profile. The `workPayout` field on this relation identifies the agent’s selected personal account at the shop’s bank. A sole eligible account can receive payments automatically. Multiple eligible accounts require an explicit selection. Posted receipts and active reservations retain their original wallet IDs.

## Account operations through the Subject SDK

Use `api.wallets({ id })` for the personal overview and `api.storeWallets({ id, data: { storeId } })` for a Store. The frontend composes the section for its audience. The requested operation returns an error when the caller lacks its Permission. Load receipts separately through `walletHistory` or `storeWalletHistory`. On the server, supply the caller's bearer token in `options.headers.Authorization`.

For purchases, `checkoutWalletOptions` returns estimates. Prepare and confirm the selected source through `prepareWalletPayment` and `confirmWalletPayment`, or `prepareStoreWalletPayment` and `confirmStoreWalletPayment` with the paying Store's ID. Keep the payment intent and operation key on retry. Changing the account requires new terms.

## Transfer and exchange examples

The following calls use the Subject server SDK. Pass the authenticated Subject ID and its bearer token. The amount is expressed in units of the selected currency. For example, `"29.90"` means 29 dollars and 90 cents for USD. The currency's configured precision determines the accepted fraction.

```ts
import { api } from "@sps/rbac/models/subject/sdk/server";

const options = { headers: { Authorization: `Bearer ${accessToken}` } };
const account = { id: subjectId, options };
const transfer = {
  walletId: checkingId,
  recipientWalletId: savingsId,
  currencyId: usdId,
  targetCurrencyId: usdId,
  offerId: transferOfferId,
  purpose: "Savings",
} as const;

const debit = await api.quoteWalletTransfer({
  ...account,
  data: { ...transfer, mode: "debit", quantity: "29.90" },
});
const credit = await api.quoteWalletTransfer({
  ...account,
  data: { ...transfer, mode: "credit", quantity: "29.90" },
});
```

With a fixed sender-paid fee of 1 USD, the debit quote takes 29.90 USD and delivers 28.90 USD. The credit quote takes 30.90 USD and delivers 29.90 USD. Both quotes name the servicing Store and accepted tariff version. The user confirms one quote. Persist the operation key with that confirmation and reuse it when retrying.

```ts
const receipt = await api.confirmWalletTransfer({
  ...account,
  data: { walletId: checkingId, quoteId: credit.id, operationKey },
});
```

For a Store transfer, use `quoteStoreWalletTransfer` and `confirmStoreWalletTransfer` with `storeId` on both requests. Only an authorized owner may confirm. The transaction records the confirming Subject as its [initiator](../subjects-to-billing-module-transactions/README.md).

For RUB and a token, publish a one-off service SKU at the bank with the two currencies and the bank’s prices. The customer calls `quoteWalletExchange`, supplies the same multicurrency wallet on both sides, the two distinct currency IDs, and the offer ID. The quote returns the entered `quantity`, its `mode`, the principal `sourceAmount` and `targetAmount`, and the final `debit` and `credit`. Confirming returns both `receiptId` and `orderId`. Use `offerPriceHistory` with the Store and offer IDs and either `at` or the time range `from`, `to` to look up that bank's published prices.

The Subject admin form lists these links through the standard SDK `api.find`, which hydrates authorized records from `GET /api/rbac/subjects-to-billing-module-wallets`. The standard RBAC read permissions control access. Wallet operations use the authorized Subject operations.
