# Transaction

A reservation holds funds in the sender’s wallet until work settles or the payer releases the hold. Posting a transfer debits the sender and credits the recipient in the same currency. Settlement records the work charge, provider charge and any refund of an unused advance. An unknown provider result leaves the reservation open for reconciliation.

The store and operation key identify one work transaction. Retrying the same terms returns the saved receipt. Retrying with a different amount, party, task or currency fails. `transactions-to-wallets` identifies the wallets that supplied and received the funds. The transaction retains the subject IDs used to authorize the work and attribute the charge.

The Subject service checks access and resolves wallet ownership. Billing posts the transfer and its wallet links within the caller’s transaction.

## Transfers, exchange and order payments

Subject authorizes the actor and selected wallets. Ecommerce supplies the service, store assignments, accepted quote, charges and any order allocations. Billing posts the confirmed terms through `transaction.postWalletOperation`. An operation key belongs to the actor and operation type. Retrying identical terms returns the same receipt. Changing the store, parties, amounts or terms under that key raises a conflict.

The receipt’s `walletPosting` contains the exact principal and fee movements, currencies, wallets, accepted terms and charges. The receipt preserves currency precision and the gross debit, gross credit and net change for each wallet and currency. Each internal charge identifies its movement by `chargeId`. An external charge carries its provider confirmation. A zero charge creates no movement. For older work receipts `walletPosting` is null. Their original amounts and wallet links remain available.

Transfers, purchases and refunds have one principal movement. An exchange debits the client and credits the bank in the source currency, then debits the same bank wallet and credits the client in the other currency. Additional internal charges identify their payer and recipient wallets. Posting validates each currency and computes the change per wallet and currency. Available funds equal the balance minus open holds, including outstanding advances. Order writes, receipt allocations, charges and balance updates share the caller’s database transaction.

`transaction.listWalletOperations(walletIds, { before, limit })` returns the matching receipts and a cursor for the next page. Receipts match principal parties and fee movements. A Subject reader authorizes the wallets and selects the fields its caller can see. `transaction.availableBalance(walletId, currencyId)` returns decimal strings for `total`, `held` and `available`.

## Work funding and order expenses

A store can select a funding wallet for a work currency. When accepting work, Subject resolves the store’s assignment or the order’s previously recorded assignment. Customer-funded work uses the customer’s wallet. Billing keeps the payer and recipient wallets on the reservation. Advances, settlement and any unused advance refund follow those recorded wallets after the store changes its settings.

The store’s order expense uses the settled work amount. For example, a reservation of 12 with a final charge of 8 produces one expense of 8, including any consumed advance. Charging the customer 15 for the order produces a separate payment of 15. An unresolved provider result leaves the hold open. Seller history identifies the undistributed portion of older receipts shared by several order tasks. An explicit allocation reduces that remainder.

## Upgrading an installation

Pause paid intake, checkout and wallet writes. Drain accepted provider requests and record outstanding request IDs for reconciliation. Back up PostgreSQL and receipt storage.

From `apps/api`, save the opening balances, invoices, payment intents, store IDs and receipt links to a private manifest outside the checkout. Then run the standard repository migration and compare the result before reopening intake.

```sh
bun src/db/wallet-cutover.ts prepare /absolute/private/wallets-before.json
(cd ../.. && npx nx run api:db:migrate)
bun src/db/wallet-cutover.ts verify /absolute/private/wallets-before.json
bun src/db/order-receipts.ts --list
```

The migration preserves each balance row, receipt ID, operation key, provider connection ID and credential version. Old tables remain available with a `_legacy` suffix. Any conflicting ID or missing provider connection rolls back the cutover. The previous clients’ subject–currency route reads and writes the corresponding Billing balances. Install the API and workers together so all transfers use the same ledger.
