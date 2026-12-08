# Order wallets

The `work-payer` link identifies the USD wallet the buyer selected when
approving the metered order's work tariff. The order stores the approved tariff
and a digest of the approved bank terms. Each paid request checks that the
selected wallet and the store's bank terms still match the agreement.

Operators with a granted permission can read the links through
`GET /api/ecommerce/orders-to-billing-module-wallets/admin-records`.
