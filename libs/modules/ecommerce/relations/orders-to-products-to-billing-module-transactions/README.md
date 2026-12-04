# Billing transactions for an order line

Each row links an order line to its Billing transaction. Resolve the order and product from the line, and the money from Billing.

The `wallet-deposit` variant identifies the credit issued for a confirmed wallet top-up. Order fulfillment claims the line, credits its wallet and records this link in the same transaction. A repeated provider notification returns without crediting the line again.
