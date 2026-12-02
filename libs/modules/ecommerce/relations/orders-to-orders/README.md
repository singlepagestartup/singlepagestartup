# Orders to orders

A wallet checkout quote is an Order with a limited lifetime. This relation connects each quote to the purchase Order it prices. A buyer can request a fresh quote for the same purchase. The Order service checks the selected wallet, currency and accepted terms at confirmation.
