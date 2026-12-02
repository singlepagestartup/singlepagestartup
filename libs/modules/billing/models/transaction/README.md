# Transaction

Billing records a reservation, its advances and the posted movements that settle it. Each transaction has a currency, amount, purpose and state. The transaction settlement relation identifies the original reservation for each posted settlement. The transaction-to-wallet relation identifies the sender, recipient, provider wallet and recipient of any advance. Available funds equal the wallet balance less outstanding holds.

## Transfers, exchange and order payments

`transaction.postWalletOperation` receives wallets, currencies, amounts and monetary charges. Each charge identifies its movement or carries an external provider confirmation. A zero charge creates no movement. Transfers, purchases and refunds have one principal movement. An exchange has two principal movements in opposite directions and different currencies.

Posting checks currency support and precision under the wallet locks, updates balances and saves the receipt in the caller’s transaction. The receipt preserves the precision and the gross debit, gross credit and net change for each wallet and currency. Repeating the same terms for a sender wallet, operation type and operation key returns the saved receipt. Different monetary terms under that key produce a conflict.

`transaction.listWalletOperations(walletIds, { before, limit })` returns receipts and the next page cursor. A wallet matches its principal movements, fee movements and outstanding advance. The Subject reader authorizes access to the wallets. `transaction.availableBalance(walletId, currencyId)` returns decimal strings for `total`, `held` and `available`.

A confirmed external payment credits the recipient with `transaction.creditExternal`. The caller supplies the destination wallet, currency, amount, purpose and an operation key. The receipt has a positive total on the receiving wallet. Repeating the same credit returns that receipt. The card checkout calls this operation only after verifying the provider's paid invoice.

## Work funding and order expenses

For a usage-priced order, RBAC places a customer hold for the amount in the accepted tariff. Each executor receives the measured cost in a separate store-funded transfer. After the request completes, RBAC collects one payment including the store’s markup and releases the hold. The collection can leave the customer’s USD balance negative. An ordinary wallet transfer still requires sufficient available funds.

Ecommerce allocates each payout and the customer payment to the order. A fixed-price order records the store’s actual expenses and collects its agreed price at the configured stage. RBAC links the receipts to the execution and its participants. [Execution](../../../rbac/models/execution/README.md)

## Admin

Open **Billing → Transaction** to inspect posted movements and reservations. Select a transaction ID to see its amount, currency, state and participating wallets. Each wallet link opens its balances and operation history.

The client and server SDKs read the list through `GET /api/billing/transactions/admin-records`. The operator or a role with permission for that route can read it. Wallet roles in the detail view use the separate [transaction–wallet relation](../../relations/transactions-to-wallets/README.md).

## Installation

Run the standard repository migrations with `npx nx run api:db:migrate`. The Subject–Currency API reads and writes the default wallet balance through its relation’s database view. It shares the same balance rows as the wallet API.

Select each account’s currencies and servicing Store in the Subject SDK. Configure the participating Store’s revenue and funding wallets and publish its service offer. An owner can end a servicing assignment using `endAssignment`. Posted receipts remain available in the Subject history.
