# Transactions to Wallets

Each row links a Billing transaction and one wallet. The posting service writes a `sender` and a `recipient` row, including when both identify the wallet credited by a deposit. Work reservations can also identify the `provider` and `advance-recipient` wallets. The transaction holds its currency.

The administrative API lists the saved rows. Wallet history and work receipts resolve the participants through their variants.
