# Transaction relationships

The `settlement` variant links a payment to its original reservation. Work and provider expenses can settle separately. The transaction’s wallet relations identify the participants.

The `allocation` variant links an independently assigned portion to the original transaction. The portion records its own amount. The original transaction carries the wallet movements.

The `refund` variant links a refund receipt to the original receipt. In each variant, `settlementTransactionId` identifies the resulting transaction and `reservationTransactionId` identifies its source.
