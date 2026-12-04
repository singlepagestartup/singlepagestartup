# Store wallet assignments

A servicing assignment records the bank for a client wallet. RBAC checks current ownership when the Subject enrolls a wallet. Each wallet has at most one active bank. Switching banks closes the old period and opens the new one under the same database lock.

The relation stores the assignment role in `variant`. [Assignment currencies](../stores-to-billing-module-wallets-to-billing-module-currencies/README.md) link the assignment row to its settlement currency. For a Store's own accounts, select a role and currency. This currency selects the account the Store uses for that role. A multi-currency wallet can fund several assignments. A Store can route USD and RUB to different revenue accounts even when both accounts accept both currencies. The assignment can exist before the first deposit creates a balance. Billing Wallet maintains its list of accepted currencies. `revenue` accepts wallet checkout payments. `work-funding` identifies the account that funds accepted work. `exchange` and `commission` select settlement wallets for those banking services. A Store may assign one `bank-settlement` wallet for both roles. Both currencies of an exchange must resolve to the same bank wallet.

The account owner uses the Subject SDK to request an assignment. The banking Store publishes an offer before clients can enroll. A merchant can continue using its external provider without configuring a revenue wallet.

An assignment carries its own ID, `startsAt` and optional `endsAt`. An accepted work order records its funding assignments. Each banking receipt records the assignments used to settle it. Changing a Store setting affects future business and leaves these historical references available.

[Bank offer publication](../stores-to-products/README.md#bank-offers) · [Order receipts and allocations](../orders-to-billing-module-transactions/README.md)

The Store admin form lists assignments through `GET /api/ecommerce/stores-to-billing-module-wallets/admin-records`. A role with read permission or the operator key can view them. Changes to assignments use the authorized Subject operations.
