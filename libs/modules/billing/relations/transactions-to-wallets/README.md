# Transaction wallets

Each transaction has one record identifying the sending wallet, receiving wallet and currency. A reservation can also identify the wallet receiving an advance and the provider wallet that must retain the accepted currency until settlement. Billing commits the transaction and these wallet roles together.

The Billing transaction detail view reads wallet roles through the relation SDK and `GET /api/billing/transactions-to-wallets/admin-records`. Access requires operator credentials or a role with permission for this route.
