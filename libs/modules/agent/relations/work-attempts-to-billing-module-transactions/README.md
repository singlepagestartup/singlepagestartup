# Work attempt transactions

A funded Agent work attempt links to the Billing transaction that reserves its payment. Settlement adds up to two receipts, one for work and one for the provider expense. The `variant` identifies the role of each transaction. A retry reads the existing links. Attempts with zero cost have no reservation.
