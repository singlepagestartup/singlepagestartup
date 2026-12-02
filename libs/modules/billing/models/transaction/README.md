# Transaction

Billing records a reservation, its advances and the posted movements that settle it. Each transaction has a currency, amount, purpose and state. A posted settlement may reference its original reservation. The transaction-to-wallet relation identifies the sender, recipient and recipient of any advance. Available funds equal the wallet balance less outstanding holds.

## Transfers, exchange and order payments

`transaction.postWalletOperation` receives wallets, currencies, amounts and monetary charges. Each charge identifies its movement or carries an external provider confirmation. A zero charge creates no movement. Transfers, purchases and refunds have one principal movement. An exchange has two principal movements in opposite directions and different currencies.

Posting checks currency support and precision under the wallet locks, updates balances and saves the receipt in the caller’s transaction. The receipt preserves the precision and the gross debit, gross credit and net change for each wallet and currency. Repeating the same terms for a sender wallet, operation type and operation key returns the saved receipt. Different monetary terms under that key produce a conflict.

`transaction.listWalletOperations(walletIds, { before, limit })` returns receipts and the next page cursor. A wallet matches its principal movements, fee movements and outstanding advance. The Subject reader authorizes access to the wallets. `transaction.availableBalance(walletId, currencyId)` returns decimal strings for `total`, `held` and `available`.

A confirmed external payment credits the recipient with `transaction.creditExternal`. The caller supplies the destination wallet, currency, amount, purpose and an operation key. The receipt has a positive total on the receiving wallet. Repeating the same credit returns that receipt. The card checkout calls this operation only after verifying the provider's paid invoice.

## Work funding and order expenses

CRM links tasks to Billing transactions and records the accepted stage and run budgets. RBAC records the authorized parties, funding assignment and provider reconciliation on its Subject-to-Transaction relation. RBAC locks the work request and task budget, computes spending across linked transactions, and posts the reservation and its associations in the same database transaction. Settlement uses the wallets selected at reservation. Billing retains the currency precision and any provider wallet needed to protect an outstanding hold.

Ecommerce records the accepted commercial terms on the order. A settled expense of 8 from a reservation of 12 allocates 8 to the order. Any subsequent customer payment is a separate receipt.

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

Run both manifest commands with the new checkout’s script against the same database. It compares wallet owners, balances, reserves, posted receipts, transaction parties, currency precision, store wallet assignments and retail line quantities. For migrated work, it compares the original receipt fields with the values reconstructed from Billing, CRM, RBAC and Agent. The WorkAttempt migration links each funded attempt to its original reservation and checks the provider history before moving the attempt, step, event and publication references out of RBAC. Conflicting references roll back the migration. Repeat the migration and verification before resuming payments.

After migration, select each account's currencies and assign its servicing Store using the Subject SDK. Configure revenue and funding wallets in each participating Store and publish its own service offer. During a rollback, pause new confirmations and keep the upgraded ledger and accepted terms available for historical reads and reconciliation. To suspend transfers and exchanges for one account, its owner can end the current servicing assignment through the Subject SDK using `endAssignment` with the assignment, Store and wallet IDs. New transfers and unconfirmed quotes then fail the servicing check. Use the same signed Subject to read `history`; already posted receipts retain their original bank and fee recipients.
