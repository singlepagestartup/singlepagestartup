# Transactions to Wallets

Each row identifies one transaction, one wallet and that wallet’s role. Transfers have a sender and a recipient. An external deposit has a recipient. Work reservations can also identify the provider and the recipient of an advance. A posted internal fee uses the paying and receiving wallets attached to the fee transaction.

A personal transfer plan stores its accounts as `plan-sender` and `plan-recipient`. Only the owner's Subject statement reads these links. They do not appear in wallet history or count as postings. Confirmation creates a separate payment with the ordinary sender and recipient links.

The standard API provides create, read, update and delete operations under the applicable RBAC permissions. The SDK hydrates the authorized relation rows through the same collection and detail routes. Wallet history and work receipts resolve the participants through their variants. A direct correction to a posted relation changes its recorded participants and leaves the posted balance movements in place. Use the Billing posting operations for new movements or refunds.
