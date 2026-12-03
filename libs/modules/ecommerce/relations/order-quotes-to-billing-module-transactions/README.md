# Order quotes to Billing transactions

When a customer confirms a bank transfer or exchange, Ecommerce records the bank quote's Order ID and the posted Billing transaction ID here. A repeat confirmation can resolve to the same receipt. The bank quote is an Order with type `quote` before execution. A purchase from a merchant instead links its original Order to a PaymentIntent. The paid wallet Invoice identifies the receipt for that purchase.

[Wallet checkout](../../models/order/README.md#wallet-checkout)
