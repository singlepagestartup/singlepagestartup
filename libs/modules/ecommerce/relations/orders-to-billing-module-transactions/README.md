# Orders to Billing transactions

A bank transfer or exchange stores its accepted terms on an Order. When the customer confirms, a row with variant `bank-quote-confirmation` links that Order to the posted Billing transaction. Its amount is empty. The bank locks the Order before checking for an earlier confirmation, so the same request returns the same receipt.

Each allocation records how much of one posted Billing transaction belongs to an Order or one of its product lines. Several orders or lines can share a receipt. The allocation identifies the receipt, Order, optional line, and optional fee charge. Its variant identifies the purpose, such as `purchase`, `exchange-debit`, or `exchange-credit`. Repeating the same allocation returns its original row. The allocation service locks the receipt while checking the combined amounts in each currency against the posted principal or fee. Only allocation variants contribute to these totals and the order payment history.

Wallet checkout records a purchase against each paid product line, consumes inventory and marks the Order paid in one transaction. An exchange records its debit and credit separately. A bank fee uses the `chargeId` from the posted receipt and accepted quote. When the buyer purchases the fee as an add-on, its allocation also identifies that order line.

For a payout, the issuer confirms its bank quote and calls the Subject SDK’s `allocate` command with its Store ID, the transaction ID, the recipient’s Order and a decimal amount. Authorization uses the wallet and Store assignment captured by the accepted quote. A settled work reservation can cover expenses up to the amount actually settled.

The `orderPayments` command includes earlier product refunds. Each historic refund references the original purchase or fee allocation through `originalAllocationId`. It reports the amount returned and the original receipt. Projects decide how to handle new product returns. A manual corrective payment has its own authorization and receipt. Billing continues to settle or release work reservations under their recorded terms.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Wallet checkout](../../models/order/README.md#wallet-checkout)
