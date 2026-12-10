# Wallet selected for a deposit

Checkout records the wallet chosen by its owner for each deposit line of a payment attempt. The allocation and its wallet are saved together. A retry reads the same destination, and payment confirmation credits it once. Operators can inspect the links through the relation’s read-only API. Foreign keys preserve both endpoints.
