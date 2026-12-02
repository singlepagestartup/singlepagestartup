# Wallet currency balances

Each row records an amount in one currency for one wallet. The available balance is the sum of those rows less outstanding reservations. The migration preserves historical row IDs and amounts, including separate top-ups in the same currency. Transfers update both wallets in one database transaction.

The balance service locks the currency and wallet before applying a change. Currency settings, transfers, and work reservations use the Billing services to check the allowed currencies and precision. PostgreSQL also checks the persisted limits when the writable Subject–Currency view updates a balance directly.
