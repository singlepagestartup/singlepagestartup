# Transactions to Wallets

Each row identifies one transaction, one wallet and that wallet’s role. Transfers have a sender and a recipient. An external deposit has a recipient. Work reservations can also identify the provider and the recipient of an advance. A posted internal fee uses the paying and receiving wallets attached to the fee transaction.

Administrators with the applicable RBAC grants can create, read, update and delete the saved rows using the standard API. `GET /api/billing/transactions-to-wallets/admin-records` remains available for administrative lists. Wallet history and work receipts resolve the participants through their variants. A direct correction to a posted relation changes its recorded participants and leaves the posted balance movements in place. Use the Billing posting operations for new movements or refunds.
