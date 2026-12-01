# Order transaction allocations

An allocation attributes a posted Billing amount to an Order. It records `orderId`, `transactionId`, `purpose`, `currencyId`, the exact decimal `amount` and an `allocationKey`. A commercial line can be identified by `orderLineId`. A fee allocation also carries the receipt's `chargeId`.

The service locks the receipt before it compares existing allocations with the posted amount. A payout of 10 can be split into 6 and 4 across two Orders. Repeating an allocation key returns its original row when all terms match. A different currency or an allocation greater than the unassigned amount is rejected. Adding an allocation leaves wallet balances unchanged.

To fund a payout through the Subject SDK, create a transfer quote with `purpose: "payout"`, the issuer's `payoutStoreId`, its `walletId`, and the holder's `recipientWalletId`. The issuer or payment agent must own a revenue or bank-settlement assignment for that wallet and currency. Confirm the quote, then call `allocate` with the same issuer as `storeId`, the posted `transactionId`, the holder's `orderId`, a portion and an allocation key. The receipt identifies both the servicing bank and the issuer. A different Store may have sold the holder's order.

Wallet checkout posts the receipt, consumes inventory and records a purchase allocation in one transaction. Refunds reference the original purchase allocation. Each fee refund links back to its fee allocation. The refund uses the original wallets even after the Store changes its revenue account. A refunded portion of a fee is calculated from the cumulative share of principal returned, rounded in the fee currency. A final full refund returns the remaining refundable fee. A nonrefundable fee stays with its original recipient. A linked Store can issue a refund only when its ID matches the selling Store on the purchase receipt. For an original purchase or fee, `refundableAmount`, `refundedAmount` and `remainingRefundable` show the accepted limit, amount returned and amount still available. Each return row identifies its `originalReceiptId`.

The Subject SDK's `orderPayments` command returns the permitted movements for an Order. Provider payments retain their Invoice and PaymentIntent references. They appear once per paid invoice. A settled work reservation can fund an expense up to its actual settlement amount. Its original hold contributes no expense.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Wallet checkout](../../models/order/README.md#wallet-checkout)
