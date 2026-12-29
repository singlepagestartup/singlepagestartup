# Subject wallets

The default relation links a subject to its primary Billing wallet. Each subject has at most one default wallet, and each wallet belongs to one subject. Creating a default wallet for the first time locks the subject so concurrent operations use the same wallet.

The relation stores a personal account's display title. A historical link to a Store account's creator conveys no personal access, even if its settlement assignment has ended or was archived. A bank's `servicing` assignment alone leaves the wallet personal. See [Store wallet assignments](../../../ecommerce/relations/stores-to-billing-module-wallets/README.md) for shared access.

For an assigned agent, the shop owner can choose a personal account for USD payouts in the employee’s profile. The agent can receive the first USD payment into an account they already use for another currency. The `workPayout` field on this relation identifies the agent’s selected personal account at the shop’s bank. A sole eligible account can receive payments automatically. Multiple eligible accounts require an explicit selection. Posted receipts and active reservations retain their original wallet IDs.

## Account pages

The personal list lives at `/:language/rbac/subjects/billing-module/wallets`. For company accounts, use `/:language/rbac/subjects/ecommerce-module/stores/:storeId/billing-module/wallets`. Append `/:walletId` to open an account. Use `walletHref` from the Subject model SDK to build links.

| Suffix after `/:walletId`      | What opens                                               |
| ------------------------------ | -------------------------------------------------------- |
| None                           | Balance and available actions                            |
| `/transactions`                | All visible transactions for the account                 |
| `/transactions/:transactionId` | One transaction within the same account                  |
| `/exchange`                    | Exchange and rates for a personal account                |
| `/settings`                    | Name, servicing bank, currencies and company assignments |
| `/transfer`                    | Transfer from this account                               |

### Personal deposits

Both **Top up** links use `walletDepositHref` from the Subject model SDK. The list opens `/:language/ecommerce#wallet-plans` with no recipient. The balance of a personal account serviced by a bank adds `?depositWalletId=:walletId` before the fragment. Keep the `wallet-plans` anchor on the bank offers section when replacing the page. A customer who has no servicing bank first chooses one in **Account settings**.

Checkout always shows the receiving account. It accepts a suggested ID only from the eligible accounts returned for this customer and offer. The customer can change the selection. Switching the payment currency keeps the selected account if it still qualifies. If it no longer qualifies, checkout requires another selection. An ID in the URL grants no access. The [Subject service](../../models/subject/README.md#wallet-operations) checks eligibility again before crediting the payment.

Use a transfer by ID to send funds from a personal account to a company. A confirmed external payment credits only the selected personal account. The bank needs a reserve in the target currency for an exchange.

### Account settings

Search by currency code or name. Save the full selection, including currencies outside the current search results. The [wallet currency rules](../../../billing/models/wallet/README.md#connected-currencies) also apply to company accounts. The currency of a first incoming payment can be absent from the selection.

The company's Accounts tab lists all its accounts. Select a row to open the balance. The company header stays visible on every account page, and its Accounts tab returns to the list. The second navigation bar belongs to the selected account. The header shows the saved name and full account ID. Copy the ID from any section. Use Transactions to inspect amounts, fees and participants.

Rename an account with `billingModuleWalletFindByIdTitleUpdate` or `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate`. Pass the account IDs and `data: { title }`. Selecting another servicing bank ends the previous assignment when you save.

Use Account settings to manage the selected account's assignments. An account can accept payments and fund work in the same currency. Both uses share a single balance. Use Company settings → Work payments to connect an existing source and Company settings → Banking services to manage the company's own bank offers and settlement accounts.

For existing installations, use the Host SDK to remove the retired wallet pages `b6a62b99-4c93-458c-bc9f-1209233573ed` and `d4c16254-d019-4950-a853-5812d2aea389`, their page links and any grants specific to those records. Seeding alone leaves removed records in place. If company account pages were already installed, align their layout and widget links by ID with the repository snapshots. Remove any links to the former company account pages for funding, payouts and exchange. Verify that every active company account URL opens the same company header and that the retired pages return a page lookup error.

## Account operations through the Subject SDK

Pass the authenticated Subject ID as `id`. Put path identifiers on the request itself, GET filters and pagination in `params`, and write fields in `data`. The personal and store lists have separate permissions. A store balance includes its currency title, code and precision, so the store view can show balances and history when the personal overview is unavailable.

| Read                   | Subject SDK method                                                         | Required IDs besides `id`                         |
| ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------------- |
| Personal overview      | `billingModuleWalletFind`                                                  | None                                              |
| Personal wallet        | `billingModuleWalletFindById`                                              | `billingModuleWalletId`                           |
| Personal receipts      | `billingModuleWalletFindByIdHistory`                                       | `billingModuleWalletId`                           |
| Store accounts         | `ecommerceModuleStoreFindByIdBillingModuleWalletFind`                      | `ecommerceModuleStoreId`                          |
| Store account          | `ecommerceModuleStoreFindByIdBillingModuleWalletFindById`                  | `ecommerceModuleStoreId`, `billingModuleWalletId` |
| Store settings options | `ecommerceModuleStoreFindByIdBillingModuleWalletOptions`                   | `ecommerceModuleStoreId`                          |
| Transfer offers        | `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind` | `ecommerceModuleStoreId`, `billingModuleWalletId` |
| Store receipts         | `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory`           | `ecommerceModuleStoreId`, `billingModuleWalletId` |

Use the copy icon next to the full ID in the account header. On the sending account, select the currency and **Transfer**, then paste the destination ID. The client calls `billingModuleWalletFindByIdTransferRecipientFindById` for personal accounts or `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindById` for company accounts. Pass the source IDs from the table, `billingModuleRecipientWalletId` and `params: { currencyId }`. The response contains only `bankId`. A null value means the transfer is unavailable. Checking an ID creates no quote or transaction.

To open a receipt directly, pass `params: { transactionId }` to either history method. Use the receipt ID and omit the previous page’s cursor. The result contains an empty `items` array if the receipt falls outside that wallet’s visible history. Pass `params: { kind: "exchange" }` to list exchanges. You can combine both filters. To read the next page, keep the same filters and pass `nextCursor` as `before`.

Use `currencyIds` in Store wallet settings to edit all currencies linked to the wallet, including those with a zero balance. A Store owner can see every balance once the Store has an active settlement assignment on the wallet. A currency with `roles: []` has no assignment for that Store. Spending and history still require an active assignment in the selected currency.

A transfer between customers of the same bank can credit a currency the recipient has never held. A bank receiving funds directly into its own settlement account needs an active bank settlement assignment for the transfer currency. To send money to a company, use the same transfer form and paste its account ID.

For checkout estimates, call `ecommerceModuleOrderFindByIdWalletOptions` with `ecommerceModuleOrderId` and `params: { currencyId, offerId }`. Prepare and confirm the selected source through `billingModuleWalletFindByIdOrderFindByIdPaymentPrepare` and `billingModuleWalletFindByIdOrderFindByIdPaymentConfirm`. A store payment uses `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepare` and `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirm`. Pass `billingModuleWalletId` and `ecommerceModuleOrderId` on both calls. For a store source, also pass `ecommerceModuleStoreId`. Keep the payment intent and operation key on retry. Changing the account requires new terms.

## Transfer and exchange examples

The following calls use the Subject server SDK. Pass the authenticated Subject ID and its bearer token. The amount is expressed in units of the selected currency. For example, `"29.90"` means 29 dollars and 90 cents for USD. The currency's configured precision determines the accepted fraction.

```ts
import { api } from "@sps/rbac/models/subject/sdk/server";

const options = { headers: { Authorization: `Bearer ${accessToken}` } };
const account = { id: subjectId, billingModuleWalletId: checkingId, options };
const transfer = {
  recipientWalletId: savingsId,
  currencyId: usdId,
  targetCurrencyId: usdId,
  offerId: transferOfferId,
  purpose: "Savings",
} as const;

const debit = await api.billingModuleWalletFindByIdTransferQuote({
  ...account,
  data: { ...transfer, mode: "debit", quantity: "29.90" },
});
const credit = await api.billingModuleWalletFindByIdTransferQuote({
  ...account,
  data: { ...transfer, mode: "credit", quantity: "29.90" },
});
```

With a fixed sender-paid fee of 1 USD, the debit quote takes 29.90 USD and delivers 28.90 USD. The credit quote takes 30.90 USD and delivers 29.90 USD. Both quotes name the servicing Store and accepted tariff version. The user confirms one quote. Persist the operation key with that confirmation and reuse it when retrying.

```ts
const receipt = await api.billingModuleWalletFindByIdTransferConfirm({
  ...account,
  data: { quoteId: credit.id, operationKey },
});
```

For a Store transfer, use `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote` and `ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm` with `ecommerceModuleStoreId` on both requests. Only an authorized owner may confirm. The transaction records the confirming Subject as its [initiator](../subjects-to-billing-module-transactions/README.md).

For RUB and a token, publish a one-off service SKU at the bank with the two currencies and the bank’s prices. The customer calls `billingModuleWalletFindByIdExchangeQuote`, supplies the same wallet ID for the debit and credit, the two distinct currency IDs and the offer ID. The wallet needs the debit currency. The bank links the credit currency when it posts the exchange. A Store needs an assignment for the debit currency. The exchange creates no Store assignment. The quote returns the entered `quantity`, its `mode`, the principal `sourceAmount` and `targetAmount`, and the final `debit` and `credit`. Confirming returns both `receiptId` and `orderId`. Use `ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory` with `ecommerceModuleStoreId`, `ecommerceModuleOfferId` and either `params: { at }` or `params: { from, to }` to look up that bank's published prices.

The Subject admin form lists these links through the standard SDK `api.find`, which hydrates authorized records from `GET /api/rbac/subjects-to-billing-module-wallets`. The standard RBAC read permissions control access. Wallet operations use the authorized Subject operations.
