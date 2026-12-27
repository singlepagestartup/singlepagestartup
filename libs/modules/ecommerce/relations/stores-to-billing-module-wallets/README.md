# Store wallet assignments

A servicing assignment records the bank for a client wallet. RBAC checks current ownership when the Subject enrolls a wallet. Each wallet has at most one active bank. Switching banks closes the old period and opens the new one under the same database lock.

The relation stores the assignment role in `variant`. [Assignment currencies](../stores-to-billing-module-wallets-to-billing-module-currencies/README.md) link the assignment row to its settlement currency. For a Store's own accounts, select a role and currency. This currency selects the account the Store uses for that role. A multi-currency wallet can fund several assignments. A Store can route USD and RUB to different revenue accounts even when both accounts accept both currencies. The assignment can exist before the first deposit creates a balance. Billing Wallet maintains its list of accepted currencies. `revenue` accepts wallet checkout payments. `work-funding` identifies the account that funds accepted work. `exchange` and `commission` select settlement wallets for those banking services. A Store may assign one `bank-settlement` wallet for both roles. Both currencies of an exchange must resolve to the same bank wallet.

Each active `owner` in `subjects-to-ecommerce-module-stores` may use the Store's settlement wallets within the assigned currencies and their HTTP Permissions. Removing the last owner leaves the Store accounts inaccessible until another owner is assigned. No balance, receipt or assignment needs to change. CRM employment and bank servicing grant no management access.

An active settlement assignment lets all current owners use that account. The same wallet may serve several currencies. Ending its last settlement assignment to the Store closes that path for everyone. No roles or Permission links change. Funding another Store only requires authority over the source. The sender supplies the destination Store and wallet IDs without fetching its balance. The bank verifies that the receiving account still accepts that currency for the Store.

The account owner uses the Subject SDK to request an assignment. The banking Store publishes an offer before clients can enroll. A merchant can continue using its external provider without configuring a revenue wallet.

In **My stores → Accounts**, the owner selects **Create account** and chooses a revenue currency. The existing `/wallets` URL opens this section. The same page lists balances, active assignments, bank offers and servicing links. Only owners with management access can change assignments. The Subject SDK sends `createStoreRevenueAccount` with `storeId` and `currencyId` to `POST /api/rbac/subjects/{id}/ecommerce-module/stores/{storeId}/billing-module/revenue-accounts`. It creates a new single-currency wallet and assigns it to the Store for revenue without adding a personal link to its creator in the same transaction. The response is the assignment ID. When the Store already has a revenue assignment for that currency, the operation returns its ID and preserves the existing account. `TOKEN` is unavailable for Store revenue accounts.

In `storeWalletAssignments` results, `sharedRevenue` indicates whether a revenue wallet also has an active revenue assignment at another Store. The response contains only assignments for the requested Store.

An assignment carries its own ID, `startsAt` and optional `endsAt`. An accepted work order records its funding assignments. Each banking receipt records the assignments used to settle it. Changing a Store setting affects future business and leaves these historical references available.

[Bank offer publication](../stores-to-products/README.md#bank-offers) · [Order receipts and allocations](../orders-to-billing-module-transactions/README.md)

The Store admin form lists assignments through the standard SDK `api.find`, which hydrates authorized records from `GET /api/ecommerce/stores-to-billing-module-wallets`. The standard RBAC read permissions control access. Changes to assignments use the authorized Subject operations.
