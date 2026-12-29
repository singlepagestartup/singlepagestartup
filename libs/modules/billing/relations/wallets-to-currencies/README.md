# Wallet currency balances

An active row connects a wallet to a currency and records the balance, which can be zero. The available balance is the sum of those rows less outstanding reservations. The migration preserves historical row IDs and amounts, including separate top-ups in the same currency. Transfers update both wallets in one database transaction. A positive first credit creates the link with its net amount. The wallet lock serializes concurrent credits. A rejected payment rolls back both the link and the amount.

The balance service locks the currency and wallet before applying a change. Currency settings, transfers, and work reservations use the Billing services to check active links and precision. PostgreSQL also checks the persisted limits when the writable Subject–Currency view updates a balance directly.
