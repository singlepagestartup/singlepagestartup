# Invoices to Transactions

The `payment` relation identifies the transaction that paid an invoice. A `wallet-deposit` relation identifies a credit to a wallet funded by that payment. The administrative API lists these relations by invoice or transaction.

A `provider-payment` link records the portion of a provider payment applied to this invoice. An invoice can use several payments or customer credit. The main payment records the invoice total once.
