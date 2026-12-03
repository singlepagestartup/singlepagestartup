# Transaction wallets

Each transaction has one record identifying the sending wallet, receiving wallet and currency. A reservation can also identify the wallet receiving an advance and the provider wallet that must retain the accepted currency until settlement. Billing commits the transaction and these wallet roles together.

Admin V2 shows the saved relation from both the transaction and its wallets.
The Billing relation SDK reads the rows through
`GET /api/billing/transactions-to-wallets/admin-records`. Access requires
operator credentials or a role with permission for this route.
