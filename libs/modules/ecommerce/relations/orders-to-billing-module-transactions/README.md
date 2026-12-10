# Orders to Billing transactions

Each row identifies an Order and a Billing transaction. The variant describes the relationship.

- `bank-quote-confirmation` links the accepted bank quote to the posted transfer or exchange. Order history reads the debit and credit in their respective currencies from the wallet totals on the receipt. Confirming the same quote again returns its existing receipt.
- `purchase` links a paid order to its receipt. Wallet checkout records one link per payment. The accepted PaymentIntent terms identify the purchased lines, and the receipt lists the posted fees.
- `work-expense` and `payout` assign an expense or payout to an order. For a full allocation, the link points to the original transaction. A partial allocation points to a Billing transaction of kind `allocation` that records the assigned amount. Its parent is the posted transaction. A line-specific allocation also has an Order line–Transaction link. Creating an allocation has no effect on a wallet balance.
- `refund` identifies a refund receipt for the order. The Billing transaction–transaction relation with variant `refund` identifies the original receipt. Its fee labels identify any fees returned.

The Subject SDK’s `allocate` command checks the Store and the Order before assigning part of a payout or work expense. The allocation service locks the original transaction, checks all assigned amounts against its settled amount and returns an existing allocation when the same request is retried.
