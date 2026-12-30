# Transaction

A Billing Transaction records its monetary amount, purpose and state. Wallet roles are rows in Transactions to Wallets. Its denomination and the precision agreed for the operation come from Transactions to Currencies. The transaction service loads those relations when constructing a financial receipt. Standard transaction reads, populated neighbours and receipts cover payment records. Read personal entries through the [Subject transaction API](../../../rbac/models/subject/README.md#personal-transactions).

## Plans and statement entries

An `entry` has a positive decimal amount, one denomination, a purpose and a direction (`expense` or `income`). Supply `eventAt` as an ISO timestamp with an explicit UTC offset or `Z` and up to three fractional digits. The service stores one instant in `eventAt` and returns it in UTC. For example, `2026-12-10T00:15:00+03:00` returns `2026-12-09T21:15:00.000Z`. The wallet displays December 10 in Moscow and December 9 in Los Angeles. The statement sorts by instant, newest first. The list of open plans starts with the earliest instant. `createdAt` records when the user entered the transaction. Neither entering nor confirming a fact posts money, changes an invoice or contacts a provider.

A plan starts as `planned`. An allocation with `complete: false` keeps it open. With `complete: true`, the allocation closes the plan as `done`, even when the final amount differs. A user can also close a plan after at least one fulfilment or cancel its remainder. Both closed states have zero remaining. Copies start open with their own day. Cancellation preserves every recorded fact.

For a planned account transfer, the statement includes the sender and recipient wallet IDs. The amount represents the intended credit. A plan neither reserves funds nor initiates payment on its due date. On confirmation, the personal wallet links the posted receipt to the plan. A smaller credit leaves the difference open unless the sender chooses to close the plan. A credit equal to the remaining balance closes it automatically. The statement counts that payment once. A plan-only query lists the earliest dates first.

A `recorded` fact counts once across all allocations. A correction preserves the previous record and its split. The new record replaces it in totals. Supply an updated split when changing an amount distributed across several plans. Matching a statement to an unused posted movement of the same direction, currency and amount transfers the allocations to that movement. An earlier version shows its original amount and a zero contribution.

`variance` subtracts the signed plan from the signed fulfilled amount. A 60 USD debit against a 100 USD expense gives +40 USD. `delayDays` compares the calendar days of the plan and the latest fulfilment in the viewer’s time zone. A payment ten minutes after a plan at 23:55 is one day late in that zone. A daylight saving transition between consecutive local midnights still counts as one day. Totals group by currency. Allocation across currencies is rejected.

The migrations leave prior rows unchanged. For existing posted transfers and movements, the statement uses the creation timestamp as the event instant and applies the same time zone as for plans. A legacy denomination without a stored precision uses the currency's configured precision. Existing receipts retain their original fields. Apply the migrations before serving the new routes and seed the corresponding user permissions. Before reversing the schema, preserve any entries and their links.

## Invoice payments

A completed wallet payment creates a succeeded Payment Intent and a paid Invoice in the same database transaction as its receipt. A wallet checkout that has already issued those documents completes them in place. The Invoice has an empty payment URL. Each execution charge has a receipt, including a zero-price execution. A hold or an allocation has its own ledger record.

For an external payment, Billing links the confirmed Invoice to a Transaction with `kind: payment`. The Transaction stores the payment provider and its payment ID when supplied. For a Stripe invoice paid in parts, each `payment-application` transaction records the applied amount and the provider’s invoice payment ID. The `payment` transaction records the invoice total once. Stripe charge and balance transaction IDs can arrive later. Repeated notifications may fill in these IDs. Conflicting IDs, amounts and currencies are rejected. Wallet deposits funded by that payment have a separate `wallet-deposit` link to the same Invoice. [Invoices to Transactions](../../relations/invoices-to-transactions/README.md)

## Transfers, exchange and order payments

`transaction.postWalletOperation` receives wallets, currencies, amounts and monetary charges. Each charge identifies its movement or carries an external provider confirmation. A zero charge creates no movement. Transfers, purchases and refunds have one principal movement. An exchange has two principal movements in opposite directions and different currencies.

The main transaction records the first principal movement. A currency exchange links it to the counter-movement. Each fee has one transaction with its amount and denomination. For a fee paid between wallets, the service uses that same record for the fee movement. A confirmed external deposit identifies the receiving wallet.

Posting checks currency support and precision under the wallet locks. Changes to balances, transactions and relations commit together. The service calculates each wallet’s debit, credit and net change in each currency when it reads the receipt. Repeating a confirmed operation with the same terms returns the same transaction. Different terms under the same key produce a conflict.

`transaction.listWalletOperations(walletIds, { transactionId, kind, before, limit, currencyIds })` returns receipts and the next page cursor. All filters are optional. A wallet matches its principal movements, fee movements and outstanding advance. Pass the receipt ID as `transactionId` to look up one operation, or `kind: "exchange"` to list exchanges. The Subject reader verifies wallet access and supplies the Store’s assigned `currencyIds`. Billing checks each wallet movement against the assigned currencies before counting rows for the page.

`transaction.availableBalance(walletId, currencyId)` returns decimal strings for `total`, `held` and `available`.

A confirmed external payment credits the recipient with `transaction.creditExternal`. The caller supplies the destination wallet, currency, amount, purpose and an operation key. The receipt has a positive total on the receiving wallet. Repeating the same credit returns that receipt. The card checkout calls this operation only after verifying the provider's paid invoice.

## Work funding and order expenses

For a usage-priced order, RBAC places one hold per request for the USD amount configured by the store. Each completed execution charges the customer using the current store formula. The store pays the executor in a separate transfer. When the request ends, RBAC releases the unused funds. Wallet history shows the original hold amount and its status. The details of a settled request show the total charged for its executions. Those charges can leave the customer’s USD balance negative. An ordinary wallet transfer still requires sufficient available funds.

Ecommerce allocates each payout and the customer payment to the order. A fixed-price order records the store’s actual expenses and collects its agreed price at the configured stage. RBAC links the receipts to the execution and its participants. [Execution](../../../rbac/models/execution/README.md)

## Admin

Open **Billing → Transaction** to inspect posted movements and reservations. Select a transaction ID to see its amount, currency, state and participating wallets. Each wallet link opens its balances and operation history.

The client and server SDKs expose `api.findPopulate()` and `api.findByIdPopulate({ id })` to retrieve full transaction rows, adjacent transaction rows, and their wallet and currency relations, including the related currency records. Wallet IDs are the traversal boundary. Each operation requires permission for the entire graph.

The SDKs expose `api.findByIdReceipt({ id })` to read one reconstructed receipt through `GET /api/billing/transactions/receipts/{id}`. This projection requires an exact receipt grant assigned to a role or the operator credential. The standard CRUD routes operate on the stored transaction fields and support administrative corrections, including records that still require their related currency or wallet links. The standard authorization policy applies to each stored-record operation. Wallet roles in the receipt view use the separate [transaction–wallet relation](../../relations/transactions-to-wallets/README.md). The posting services coordinate balances, allocations and receipts. Editing the stored records directly does not replay those posting operations.

## Installation

Run the standard repository migrations with `npx nx run api:db:migrate`. Billing stores each balance on the wallet’s currency relation. The Subject wallet API checks ownership before it returns balances or posts a payment.

Select each account’s currencies and servicing Store in the Subject SDK. Configure the participating Store’s revenue and funding wallets and publish its service offer. An owner can end a servicing assignment using `endAssignment`. Posted receipts remain available in the Subject history.
