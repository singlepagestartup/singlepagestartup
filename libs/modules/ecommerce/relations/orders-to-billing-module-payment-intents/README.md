# Ecommerce Orders to Billing Module Payment Intents Relation

## Purpose

Links orders to billing payment intents.

New purchases link each quoted Order line to its Payment Intent. Legacy rows
without a line or snapshot remain readable.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `orderId`: linked order ID.
- `billingModulePaymentIntentId`: linked payment intent ID.
- `reservationQuantity`: held stock units, including attempts created while an offer has no stock limit.
- `reservationStatus`: `none`, `held`, `consumed`, `released`, or `reconciliation`.
- `depositCreditedAt`: time the accepted deposit was credited.
- `purchaseSnapshot`: stored accepted purchase terms, including order share, charge amount,
  destination, service schedule, and formula version and inputs.

The CRUD routes return these stored fields. The private wallet checkout terms remain
internal to Billing and Ecommerce services. `findSelection` and `findByIdSelection`
reconstruct an accepted purchase with its line, offer, currency, seller and fulfiller
through the owning relations. `createSelection` and `updateSelection` coordinate the
terms and associations in one transaction.

The relation service reads held and reconciliation rows in one `findSelection` call and
sums their quantities per offer in the current Consistency transaction.
`withOfferLocks` opens or reuses a transaction. Within it, `lockOffers` locks
the offers in UUID order.

`reserveCharges` checks the complete attempt under those locks. A unique index
on Payment Intent and Order line prevents a second hold for the same line.
`settleReservations` consumes stock once, in the Billing settlement transaction.
Confirmed expiry releases held units once. An unknown provider result keeps the
hold. A late payment that cannot be fulfilled enters `reconciliation`; its paid
Invoice remains recorded and its Intent cannot issue goods or credits.
Late payment of a canceled new purchase is recorded for review. Replayed
callbacks cannot release it from reconciliation or issue the purchase.

For wallet purchases, the relation with variant `wallet-checkout` links the original Order to its PaymentIntent. Its `walletPurchaseTerms` stores the prices, quantities, applied formula inputs and expiry presented at checkout. References to order lines, offers, selected wallet assignments and the published bank tariff are stored in the corresponding relations. Canceling a pending payment releases those selections so the buyer can edit the cart. The Invoice records the ID of the posted Billing transaction when the buyer confirms payment. A standalone currency exchange uses the bank offer and its own quote.

In wallet checkout, `stock_quantity` is the number of sellable units of an offer. The service subtracts units held for other customers and consumes the purchased quantity when the payment posts.

The service validates stock attributes and updates them through Attribute's
service in the same transaction. Its repository owns SQL reads, offer locks and
transaction boundaries.

The relation API exports `service` from the same DI container instance used by
its controller. The Order bootstrap supplies this service's reservation
operations to Billing's neutral payment lifecycle before constructing the
Payment Intent app. Billing does not import Ecommerce.
`createService` in the relation bootstrap assembles the same effective service
for other owners without initializing an HTTP app.

## Variants

- `default`: renders the related payment intent using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

The accepted charge records the terms the buyer saw at checkout. Its title, amount, formula version and inputs remain available when the seller edits the catalog. The destination wallet for a top-up is recorded separately in the orders-to-billing-module-payment-intents-to-billing-module-wallets relation. Retries use the original selection.
