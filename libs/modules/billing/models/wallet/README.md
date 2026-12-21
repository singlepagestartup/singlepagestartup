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
`GET /api/billing/wallets/admin-records/{id}`. The collection uses the standard RBAC permissions. The balance and movement projection has its own read permission.
The detail returns up to 50 operations at a time. Supply `nextCursor` as `before` to read the previous operations.
