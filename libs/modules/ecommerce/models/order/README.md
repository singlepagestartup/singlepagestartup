# Ecommerce Order Model

## Purpose

Orders store cart and checkout information, including status and metadata.
The cart badge sums quantities on primary lines, including standalone services
and older lines without a selected offer. Each primary line for a product with
`kind: "deposit"` counts once. For example, a deposit
of 500.25 RUB and two products give a badge of 3. Checkout still charges
50,025 kopecks for that deposit. Attached services add nothing to the badge.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `status`: order status (default: `new`).
- `type`: order type (default: `cart`).
- `receipt`: receipt reference string.
- `comment`: optional comment.
- `subscriptionPeriodStartsAt`, `subscriptionPeriodEndsAt`: nullable fixed
  subscription delivery interval.
- `subscriptionPeriodInvoiceId`: nullable accepted paid Invoice anchor.
- `subscriptionRevokedAt`: nullable server time of explicit Role revocation;
  ordinary updates cannot set or clear it.
- `paymentFailureCanceledAt`: nullable server time identifying an automatic
  unpaid-payment cancellation. Ordinary writes cannot set it; an explicit
  cancellation clears it.
- `subscriptionSourceOrderId`, `subscriptionSourceInvoiceId`,
  `subscriptionSourceInterval`: server-managed source of the next delivery.
  A unique source-order/invoice pair makes retries return the same next Order.
- `subscriptionScheduledStartsAt`, `subscriptionScheduledEndsAt`: trusted provider
  coverage dates. Legacy accepted dates remain unchanged when provider facts
  establish the boundary for future periods.
- `subscriptionProviderInvoiceId`: unique provider/Invoice identity used to
  correlate replayed subscription events with their own Order.

The Subject purchase-history response adds `purchaseDetails` to the Order.
Its SDK interface groups saved invoice shares, receipts, the next period and
available payment actions for the current buyer. Orders, Invoices and their
relations supply those records.

## Legacy cart and saved payments

An older open cart without an offer cannot pay through a Product price.
The buyer selects a Store on the cart line. The standard Subject selection
operation saves the current quote and delivery before checkout can reserve stock.
Multiple products, ambiguous offers, missing delivery or unavailable stock leave
the cart open for correction. Existing durable historical Invoices resume their
own payment context without a new catalog quote.

## Subscription delivery period

RBAC order proceed calls the internal `acceptSubscriptionPeriod` capability
after checking the current Subject's ownership and product Role grants. The
Order service reads the configured interval and its own paid Invoices. It
records the paid period once on that Order. Each subsequent period has a new
Order, PaymentIntent and Invoice. A provider receipt supplies its coverage
dates for automatic billing. The local interval and previous paid deadline
determine coverage for a separately paid period.

Generic create/update cannot change period fields. Unchanged fields in existing
full-record update payloads are removed before writing. An OPEN Invoice and an
unrelated Order update do not change the deadline. Access expires at
`now >= subscriptionPeriodEndsAt`; requested cancellation keeps the original
deadline. Explicit Role deletion stamps `subscriptionRevokedAt` on affected
owned subscription Orders. Proceed, repeated paid transitions, recreated Roles
and automatic renewal cannot restore those Orders.

When an original checkout and its retry both settle for the same Product,
Proceed accepts each Order's Invoice and configured Token allocation once.
Each Order keeps its own paid period; those periods may overlap and are not
combined into consecutive months. The newest accepted Order by creation time,
then ID, keeps renewal. The older Order requests cancellation and retains its
paid access until its original deadline. Settlement order and repeated checks
do not change that selection.

A legacy provider-managed Payment Intent shared by several Orders keeps renewal
so cancellation cannot stop other Products. An independent retry requests
cancellation instead. New subscription checkouts use one Payment Intent per
Order. Two legacy shared contracts cannot be split automatically; their
cancellation fails explicitly for operator reconciliation. Provider cancellation
runs after delivery commits, and pending requests retry through Proceed.

Extended Order reads preserve existing payment terms when a Product's prices
or offered currencies change. The latest paid Invoice on a successful Payment
Intent in the Order's currency supplies the amount and interval. Creation time
and then Invoice ID determine the order. The Product type still selects delivery.
A Telegram `one_off` payment can settle a subscription with its saved interval.
New purchase snapshots supply each Order's own charges and share of a common
Invoice. History retains seller, fulfiller, destination and service quantities
after catalog changes. Older shared Invoices without an allocation show their
total once with the related Orders.

During the final 24 hours of a paid period, Subject Proceed prepares its next
Order. A unique source-order/accepted-Invoice pair makes repeated cron runs,
concurrent requests and receipt replays reuse that period. The next selection
keeps the primary Product and services with `recurrence=each`; first-only
services stay on the original purchase. Current prices and available stock
must still support the selection. A changed price leaves the new cart for
buyer confirmation; unavailable stock stops an automatic Stripe renewal.

For an existing Stripe subscription contract, preparation reserves stock and
creates the local Intent, Currency link and draft Invoice without a provider
checkout or debit request. Stripe owns the charge schedule. Its authenticated
Invoice adopts the draft and settles that period's reservation once. Webhooks
and the scheduled provider reconciliation use the same correlation. Ordinary
Stripe one-off payments and manual providers retain their hosted payment flow.
A prepared successor is available through its owning Subject's
`purchaseDetails.nextPeriod`, including status, dates, totals and payment URL.

Cancellation stops the provider contract and closes unpaid successors, voids
their local Invoices and releases their stock. Paid access retains its accepted
deadline. The `four_weeks` interval is 28 days; Stripe represents it as four
weekly intervals. A legacy digital/service subscription with one Product and
an unambiguous payment/currency can continue using its existing Product price
without retrofitting an offer. Ambiguous allocations and legacy physical
stock without an offer require reconciliation.

While payment is pending, the customer can still see the saved terms from a
paid Invoice or a sole open Invoice. Reading the Order leaves its accepted
period unchanged. Starting or renewing a period requires a confirmed payment.
Missing anchors,
conflicting payment currencies and ambiguous Invoice contexts require
reconciliation rather than an arbitrary fallback.

An unbilled new cart uses current Product prices. If its previously selected
currency is no longer offered, its extended read can show the saved
Order-to-Currency amount. This keeps an old cart inspectable; the checkout
attributes command still requires a current Product price in that currency.

At expiry the fulfillment service sets `status=expired` and removes access
unless another paid Order still grants it. The expired Order keeps its paid
Invoice. Role changes and period acceptance share one transaction
under Subject and Order locks. Notifications run after commit. The scheduler
processes pending payments and cleanup before scanning for due renewals.

Legacy delivering orders require the operator-only Subject freeze operation.
It checks exact ownership, current product Roles and the expected previous
`updatedAt`, then calls `freezeSubscriptionPeriod`. The server preserves the
old delivery start and calendar interval; it does not accept caller-supplied
period timestamps. Missing grants, unpaid or ambiguous invoice context and
concurrent changes require data reconciliation. Repeating a completed freeze
does not change the period.

## Variants

- `default`: order card wrapper with header and child content.
- `cart-default`: cart layout showing products, quantities, and totals. Pass the owner-scoped lines as `ordersToProducts` in customer views. Standalone use reads the lines with the permissions of the caller.
- `cart-card-default` displays a cart order from the Subject’s loaded `cartDetails`. Pass the order with `dataSource="props"`, quantity controls keyed by line ID, and currency and removal controls as JSX slots. A grouped order shows its subtotal and removal action once.
- `orders-to-products-quantity-default`: renders quantities from order-product relations.
- `purchase-default`: purchase history row. The buyer's account passes the
  Order and its `purchaseDetails` from the Subject order list. The row shows
  the paid period, invoice status, charges and the next payment when available.
- `form-field-default`: writes order data into a form field.
- `create`: client action to create a cart/order.
- `delete`: client action to delete an order.
- `find`: data-fetch wrapper for querying orders.
- `admin-form`: admin create/edit form for order fields.
- `admin-select-input`: admin select input for choosing an order.
- `admin-table`: admin table listing orders.
- `admin-table-row`: admin row showing order fields.

## Total cache and realtime

`GET /api/ecommerce/orders/:id/total` calculates totals from order-product
quantities, product price attributes and billing currencies. Its SDK query
subscribes to the contributing collection topics. The shared topic rule in
`libs/shared/utils/src/lib/topics/singlepage.ts` uses the same dependencies for
HTTP-cache generations, so a refetch after a quantity, price, relation or
currency mutation reads a fresh aggregate response. Additional aggregate
inputs must be covered in both the query and the backend topic rule.

## Checkout amounts and subscription terms

The direct Order reads `GET /api/ecommerce/orders/:uuid/checkout-attributes` and
`GET /api/ecommerce/orders/:uuid/checkout-attributes/:billingModuleCurrencyId`
require operator access. The server secret and the HTTP root grant support
these reads. The result includes the amount, payment type and any subscription
interval. The currency-specific route calculates the amount in the selected
currency.

Buyers use the RBAC Subject cart and checkout actions. Those services check
access to the Order before calculating terms. The checkout and role-revocation
services call the Order service directly.

## Cart detail capability

The backend Service exposes findByIdCartDetails for a caller that has already
established Order access. It loads the Order's lines, only their referenced
Products, totals and saved Order–Currency links through existing services. The
projection exposes `availableCurrencyIds` (the intersection of price currencies
across every line) and `billingModuleCurrencyId` when exactly one distinct
currency is saved. A saved currency may be obsolete; readers must check that it
is still available before offering checkout. It does not establish a Subject
or bypass caller authorization. The RBAC Subject order-list endpoint supplies
ownership scope and a consistent read snapshot before invoking this capability.
The SDK model exports ICartDetails; no database field or migration is needed.

## Unpriced cart lines

`findByIdTotal` returns `{ totals, unpriced, availableCurrencyIds }` internally. HTTP total routes keep
amount arrays under `data` and return diagnostics beside them. Existing SDK
`total` readers retain the `data` array. `findByIdCartDetails` and Subject purchase
history keep `totals` as an array and expose optional `unpriced` diagnostics;
each diagnostic names `ordersToProductsId`, `productId` and `reason`.

A missing or incomplete product price contributes no amount and leaves its cart
line available for removal. Missing order lines, missing configuration and source
failures still fail the read. Current Subject checkout shows the diagnostics and
blocks payment until those lines are removed. Payment calculation retains its
separate checkout validation; an omitted cart amount is not a zero-price grant.

## Payment success extension

Order supplies the Order-to-Payment-Intent relation when creating Billing's
Payment Intent service. RBAC Subject uses the resulting service for checkout,
provider callbacks and scheduled payment checks. When a provider
confirms payment, the invoice update and stock settlement share a transaction.
Observer triggers the subsequent Order check after a successful webhook.

The payment check route uses `controller/startup/find-by-id/check/index.ts`. Override its protected `onPaymentSucceeded({ order })` method to run project logic before persisting `paid`. The default hook does nothing. A failed hook leaves the order in `paying`, so a subsequent check can repeat the operation. Use idempotent SDK operations and keep payment confirmation independent of notification delivery.

The checker locks and re-reads the Order before invoking the hook. Concurrent
checks cannot invoke it after another check succeeds or explicit cancellation
wins. The hook runs inside the Order transaction; use local services for work
in that transaction. A hook must not update its own locked Order through
self-HTTP, because that separate request waits for the hook's transaction.
The payment lock permits a separate request to create a child relation that
references the Order without updating it.
The paid transition queues receipt and attachment work in Broadcast. The Order
check renders them after commit, and Subject Proceed retries unfinished jobs.
Fulfillment queues notifications in its own transaction. Subject Proceed
submits them to Notification after the receipt and attachments are ready.

RBAC Subject connects its order conversations to Order status changes and
confirmed payments when its service is created. For a fixed-price service,
Subject verifies payment and commits access to the original and the message
in the order conversation before Host renders the receipt. If rendering fails,
the buyer can still download the original. Replaying the payment event issues
the missing receipt without charging again or duplicating the original in chat.
To retry the payment check, send an
authenticated `POST /api/ecommerce/orders/{id}/check` as an operator.

Runtime SDK create calls generate IDs. For partial retries, find an existing side effect by a stable unique key, such as a slug, and use the returned ID in relations. Include all required relation fields when updating a link.

Automatic payment failures retain `paymentFailureCanceledAt` through
`canceling` and `canceled`. A later confirmed payment advances that unfulfilled,
unrevoked Order to `paid` through the normal check, including the project hook,
receipts and fulfillment. Confirmation takes precedence over the recovery
timeout. Conditional status writes preserve a concurrent explicit cancellation
or completed delivery. The scheduled checker scans these marked failures in a
separate bounded queue that rotates by ID. Explicit cancellations and legacy
unmarked canceled Orders require reconciliation; their cancellation cause
cannot be inferred from payment status alone.
Scheduled deletion retains marked payment failures and Orders with payment
links, and rechecks status under the lifecycle lock before deleting an old
unpaid cancellation.

Checkout can reopen the exact saved payment selection across several currencies.
It returns the original invoices and their current statuses. A paid currency
invoice stays paid while an unpaid currency invoice retains its own payment URL;
selecting only that remaining invoice's complete set of Orders also reuses it.
Reverse Invoice → Payment Intent → Order checks reject an incomplete selection
of a shared invoice. Recovery of a committed, unsent purchase uses the saved
allocation and provider context rather than current catalog prices or retry
request terms. An unknown provider outcome keeps the attempt and reservation
pending for reconciliation.

For a direct Product purchase, the caller records the request and its cart in
one transaction. The caller registers a deletion guard during service assembly.
Both explicit deletion and scheduled cancellation cleanup check the guard under
the Order lock. A retry of a prepared payment uses the saved allocation and
invoices. See [Subject checkout](../../../rbac/models/subject/README.md#ecommerce-checkout-routes)
for the retry window.

The private Broadcast channel `ecommerce-order-payment-effects` stores the Order
ID and the task kind. A notification task also carries the accepted status
and a digest for each recipient and template that Subject has processed.
Each checkpoint and its Notification jobs commit in one transaction under
the current Broadcast lease. If the lease expires, the next worker skips
completed recipients. A failed recipient stays eligible for retry while
the others continue. Notification tracks provider delivery separately.
The global Subject check removes up to 100 completed tasks older than seven
days per run. A failed render leaves the task available for retry. This queue
handles the SPS document and attachments. PayKeeper still builds its fiscal
items from the original checkout metadata.

## Order fulfillment

The Order records its buyer, store, CRM task, files and payment in `fulfillmentWork`. The cart and product page link to the order’s Social thread. The buyer can send text and files there.

For a fixed-price service, the assigned Subject publishes a private draft from the stage marked `invoiceAfterResult`. The order issues one invoice at the current offer price. The draft stays visible while payment is pending.

Replacing an unpaid draft keeps the invoice and its price. The buyer can preview the new file and must confirm the new wallet payment terms. Submitting the previous confirmation returns HTTP 409 and leaves the balance unchanged. Retrying the same publication preserves the current terms.

Once payment is verified, the Subject posts the original and the receipt in the same thread. Later corrections arrive there as files and use the same paid order. The decision model checks the stage instructions and the conversation before advancing.

For a metered service, each execution uses the current store formula. The original is available when the agent sends it. The buyer and authorized store employees can download files through the protected order endpoints.

For physical orders the assigned employee records preparation, tracking and delivery through the CRM workspace or Subject order API.

Previously delivered orders keep their historical specification snapshots. The employee’s knowledge stays on the employee profile.

For the public Subject routes and authorized artifact reads, see the [order work SDK](../../../rbac/models/subject/sdk/model/src/lib/order-work.ts). To migrate previously public receipts, use the [Ecommerce receipt procedure](../../README.md#legacy-order-receipts).

## Wallet checkout

A merchant assigns a revenue wallet for the purchase currency. The buyer's Subject calls `checkoutOptions` with the original Order ID and currency to see eligible accounts and the bank's optional transfer offers.

`preparePayment` creates a Billing PaymentIntent and a draft Invoice. The existing Order–PaymentIntent relation stores the accepted seller, wallets, gross debit, net credit, fees and expiry. Repeating preparation for the same valid terms returns the same PaymentIntent. The buyer confirms with `pay`, passing the original Order ID, `paymentIntentId` and an operation key.

Confirmation posts the wallet movements, pays the Invoice, succeeds the PaymentIntent, consumes inventory and advances the same Order in one transaction. Repeating a successful confirmation returns the existing receipt. Card checkout retains its provider flow. Wallet and card checkout serialize on the same Order to prevent duplicate collection.

For a subscription, each paid period has its own wallet receipt and Invoice.
The buyer confirms the period, wallet and currency. The Order saves the
accepted delivery destination in the existing purchase terms. The calling
service supplies an immutable snapshot of the subscription terms in
`checkoutMetadata.walletSubscription`. Billing stores it with the Intent.
The Subject service compares it with the current Product access before payment
and reads it again when the paid period ends.

The regular order check can prepare the successor during the final 24 hours.
Automatic payment waits until the current period expires. A different wallet,
currency, interval, destination, recurring price, fee or access agreement
requires another confirmation. First-period-only lines drop out of the renewal.
The bank calculates the fee on the remaining principal.

The `orderPayments` command returns payment amounts, any refunds recorded previously and the original receipt IDs. Each project handles new product returns under its own policy. Separately authorized sellers can read work expenses for the Order.

[Order payment allocations](../../relations/orders-to-billing-module-transactions/README.md) · [Store wallet assignments](../../relations/stores-to-billing-module-wallets/README.md)
