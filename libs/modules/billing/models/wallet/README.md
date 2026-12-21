# Wallet

A wallet has its own UUID. RBAC links a subject to its default wallet through `subjects-to-billing-module-wallets`. Billing keeps each currency balance in `wallets-to-currencies` and records the wallets involved in each transaction through `transactions-to-wallets`.

## Currency policy

The account owner selects one currency for a single-currency wallet or one or more for a multicurrency wallet. Billing stores the permitted currency IDs on the wallet. A permitted currency can receive its first payment with a zero opening balance. An authorized Subject applies the selection through `wallet.updateCurrencyPolicy(walletId, mode, currencyIds)`.

Before removing a currency, settle its open work obligations and clear its balance. Existing wallets have a null policy after upgrade. Previous work and top-up operations retain their original behavior. Explicit transfers, exchange and internal checkout require the owner to configure each participating wallet. Assign the currencies represented by existing balances and outstanding work, including advances. Billing checks that both can be represented at the configured currency precision.

Currency settings accept 0 through 18 decimal places. Unconfigured currencies use two, and Telegram Stars use zero. Internal quantities are decimal strings with up to 26 integer digits. Applied work and payment amounts use up to 18 fractional digits. Reducing a currency’s precision requires all balances and open obligations in that currency to fit the proposed precision.

## Billing administration

Use **Billing → Wallet** to inspect currency policies and open a wallet by
ID. Its detail page shows balances, open holds, available amounts and
the wallet’s operations. A transfer links to the counterparty wallet when
Billing has a wallet ID for that party.

The admin view reads `GET /api/billing/wallets` for the list and
`GET /api/billing/wallets/statement/{id}` for balances and history. The client
and server SDKs expose the statement through
`api.findByIdStatement({ id, params: { before } })`.

The stored wallet record is available through `api.findById({ id })`.
`GET /api/billing/wallets/populate/{id}` and
`api.findByIdPopulate({ id, params: { before } })` return the wallet's full
record at the root of `IModelPopulate`, its complete balance relations and
currency records, and populated transactions. Transaction graphs include their
stored association rows, currencies and linked transactions, with wallet IDs
as the cycle boundary. Permission to read the populate route grants access to
the entire graph, including provider fields stored on its transactions. Grant
it separately from standard CRUD and the statement readers.

Both specialized reads return up to 50 transactions per page. Supply
`nextCursor` as `before` to read the previous page. An unknown cursor or one
outside the wallet history returns an empty page. The statement returns the
wallet, calculated balances, currency metadata and the wallet's
movements. For a participant in a fee or exchange movement only, the original
operation's principal amount and denomination are null. The movement preserves
the participant's amount, currency and counterparty wallet ID.
Read receipt and invoice details through their own authorized operations.
