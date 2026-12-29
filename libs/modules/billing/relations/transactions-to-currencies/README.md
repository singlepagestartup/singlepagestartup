# Transactions to Currencies

Each row links a Billing Transaction to a Currency. The `denomination` variant specifies the currency of the recorded amount. The precision on the relation captures the number of fractional digits accepted for that transaction. Receipts retain that precision if the currency configuration changes later.

The Billing service records this relation in the same database transaction that creates the financial record. The administrative API lists payment associations from either endpoint. Personal entry denominations are visible only through the private Subject transaction API.
