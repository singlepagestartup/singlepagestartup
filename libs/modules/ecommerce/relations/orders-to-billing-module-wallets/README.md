# Order wallets

The `work-payer` link identifies an explicitly selected USD wallet for the
order. Before a paid request RBAC checks that the buyer owns the wallet and
that it supports USD at the store's bank. When the order has no selected wallet,
RBAC uses the buyer's eligible primary wallet or the only eligible wallet.

Operators with a granted permission can read the links through
`GET /api/ecommerce/orders-to-billing-module-wallets/admin-records`.
