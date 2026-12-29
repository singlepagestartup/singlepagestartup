# Wallet

A wallet has its own UUID. The optional `title` stores the shared name of a company account. Personal account names belong to the Subject’s wallet link. RBAC links a subject to its default wallet through `subjects-to-billing-module-wallets`. Billing keeps each currency balance in `wallets-to-currencies` and records the wallets involved in each transaction through `transactions-to-wallets`.

## Connected currencies

An active `wallets-to-currencies` link connects a currency to the wallet, including when its balance is zero. Billing opens a wallet with `createWithCurrencies(currencyIds)` and changes its selection with `updateCurrencyPolicy(walletId, currencyIds)`. Currencies selected in advance start at zero. The selection leaves existing balances untouched.

To disconnect a currency, clear its balance, settle reservations and outstanding work, and remove any active company assignment. An incoming transfer, a confirmed deposit or an exchange can credit a currency that has no balance row yet. Billing creates the link and credits the net amount in one transaction. Looking up the recipient or requesting a quote leaves the wallet unchanged. The sender needs sufficient available funds in the debit currency.

The upgrade preserves historical balances and adds zero-balance links for previously selected currencies and open work obligations.

Currency settings accept 0 through 18 decimal places. Unconfigured currencies use two, and Telegram Stars use zero. Internal quantities are decimal strings with up to 26 integer digits. Applied work and payment amounts use up to 18 fractional digits. Reducing a currency’s precision requires all balances and open obligations in that currency to fit the proposed precision.

## Negative balances

Every wallet starts with `allowNegativeBalance` disabled, including wallets created before the upgrade. Only the [Subject policy action](../../../rbac/README.md#accounting-transfers) changes it. With the policy enabled an accounting transfer can debit a connected currency beyond its available balance. Ordinary transfers, exchanges, checkout, renewals, reservations and payouts still require funds. Billing for work already performed keeps its existing settlement rules.

With 100 USD on the wallet and 20 USD held, an accounting debit of 110 USD leaves a total of −10 USD and an available balance of −30 USD. Releasing the hold makes −10 USD available. Turning the policy off preserves the debt and blocks further uncovered accounting debits. Incoming payments reduce the debt. The statement exposes signed decimal strings for each currency.

## Billing administration

Use **Billing → Wallet** to inspect connected currencies and open a wallet by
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
