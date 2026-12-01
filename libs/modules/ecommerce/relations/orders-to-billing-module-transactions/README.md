# Order transaction allocations

An allocation assigns part of a posted Billing transaction to an Order. It records the allocated `amount` and its `purpose`. For example, one exchange receipt produces separate debit and credit allocations. The receipt supplies the currency for each part. A fee takes its currency from the charge, an exchange credit from the accepted target currency, and the principal from the transaction.

- `allocationKey` identifies one allocation request within a receipt. Reusing the key with the same terms returns the same row.
- `originalAllocationId` links a principal or fee refund to the specific allocation it reverses. Partial refunds use this link to calculate how much can still be returned.
- `chargeId` selects a charge within the receipt's fee breakdown. `orderLineId` links a charge to the commercial line when the buyer ordered that fee as a separate service.

The service locks the receipt before it compares existing allocations with the posted amount. A payout of 10 can be split into 6 and 4 across two Orders. A different currency or an allocation greater than the unassigned amount is rejected. Only the posted transaction changes wallet balances.

To fund a payout through the Subject SDK, create a transfer quote with `purpose: "payout"`, the issuer's `payoutStoreId`, its `walletId`, and the holder's `recipientWalletId`. The issuer or payment agent must own a revenue or bank-settlement assignment for that wallet and currency. Confirm the quote, then call `allocate` with the same issuer as `storeId`, the posted `transactionId`, the holder's `orderId`, a portion and an allocation key. The receipt identifies both the servicing bank and the issuer. A different Store may have sold the holder's order.

Wallet checkout posts the receipt, consumes inventory and records a purchase allocation in one transaction. Refunds reference the original purchase allocation. Each fee refund links back to its fee allocation. The refund uses the original wallets even after the Store changes its revenue account. A refunded portion of a fee is calculated from the cumulative share of principal returned, rounded in the fee currency. A final full refund returns the remaining refundable fee. A nonrefundable fee stays with its original recipient. A linked Store can issue a refund only when its ID matches the selling Store on the purchase receipt. For an original purchase or fee, `refundableAmount`, `refundedAmount` and `remainingRefundable` show the accepted limit, amount returned and amount still available. Each return row identifies its `originalReceiptId`.

The Subject SDK's `orderPayments` command returns the permitted movements for an Order. Provider payments retain their Invoice and PaymentIntent references. They appear once per paid invoice. A settled work reservation can fund an expense up to its actual settlement amount. Its original hold contributes no expense.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Wallet checkout](../../models/order/README.md#wallet-checkout)

## Upgrading an existing settlement database

Pause financial writes before applying the Ecommerce repository migrations, then start the updated API. The allocation migration checks every stored currency against the linked receipt before removing the redundant column. If it reports a mismatch, use the allocation ID to reconcile the original receipt and retry. The migration preserves all allocation amounts and refund links.
