# Subject wallets

The default relation links a subject to its primary Billing wallet. Each subject has at most one default wallet, and each wallet belongs to one subject. Creating a default wallet for the first time locks the subject so concurrent operations use the same wallet.

The relation also records a display title and an explicit list of delegated Subjects. A delegate can spend from the specified account. The owner controls delegation and currency policy. The servicing bank and Store settlement roles live in Ecommerce. Historical receipts keep the accepted Store, offer version and wallet movements for the original operation.

## Account operations through the Subject SDK

Use the signed-in Subject's ID for `api.walletAccounts({ id })` and `api.walletCommand({ id, data })`. On the server, pass the caller's bearer token in `options.headers.Authorization`. The user role has permission for the accounts endpoint. The Subject verifies the owner, delegate or Store operator for each command.

For a bank transfer, request a quote with `kind: "transfer"`, the two wallet IDs, source and target currency IDs, and a decimal string such as `quantity: "29.90"`. With `mode: "debit"` the input specifies the total to debit the sender. With `mode: "credit"` it specifies the net amount the recipient should receive. The quote returns the debit, credit, fees, expiration and bank offer version. To execute it, send `confirm` with the source wallet ID, the quote ID and an operation key. Reuse that key to recover the receipt after a lost response.

For a purchase, `checkoutOptions` returns the eligible wallets and estimated amounts. In response to the buyer selecting a wallet, send `preparePayment` with the order, currency and wallet IDs to obtain a saved quote. Display its returned terms and expiration. After the buyer confirms, send `pay` with the same IDs, the quote ID and an operation key. The checkout can display and refresh its options without creating payment quotes.
