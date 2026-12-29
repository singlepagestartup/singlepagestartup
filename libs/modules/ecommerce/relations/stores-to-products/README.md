# Ecommerce Stores to Products Relation

## Purpose

Each record is an offer for one Product in one Store. The generated `sku` identifies the offer. A Store may sell several SKUs of the same Product, such as a transfer service priced in different currencies.

## Product management

A Product belongs to at most one Store. All of its offers, including hidden
and archived SKUs, must have the same `storeId`. A second Store needs its own
Product. This also applies when one person manages both Stores.
Every current owner of the Store can edit the Product and its attributes.
A personal link to the original creator grants no control over a Store's Product.
A Product without offers can have a direct Subject owner.

The seller API returns HTTP 409 for a conflicting Store. The PostgreSQL
exclusion constraint `sps_ee_one_store_per_product` enforces the same rule
for imports, direct CRUD and concurrent writers that can both pass an
initial lookup. It rejects equal `pt_id` with different `se_id`.
Each SKU keeps its own prices, settings, stock and order history.

### Upgrade an existing catalogue

Check the installed data and the seed records before updating. Include
archived offers in this query.

```sql
SELECT pt_id, array_agg(DISTINCT se_id) AS stores
FROM sps_ee_ss_to_ps_vn7
GROUP BY pt_id
HAVING count(DISTINCT se_id) > 1;
```

If the query returns rows, review the affected SKUs with the catalogue
owner. Identify the Product each Store should use and reconcile the
associated prices, service links and orders before retrying. Accepted payments
and published bank prices can prevent reassignment. The migration stops on a
conflict and leaves the data intact.

Run `npx nx run @sps/ecommerce:relations:stores-to-products:repository-migrate`
or the standard `api:db:migrate`. The relation target installs `btree_gist`
and the constraint after the Drizzle migrations. If the migration account
cannot install extensions, have the database administrator enable
`btree_gist` first. Verify that a second SKU for the original Store succeeds
and that an offer in a different Store fails.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `storeId`: linked store ID.
- `productId`: linked product ID.

## Price, delivery and inventory

### Checking a public price

The quote uses the buyer's read permissions. A product and its offer can
both be visible while the currency selector stays empty. Check the exact
`GET` permission for the `stores-to-products-to-attributes` row that connects
the offer to its price. Check the attribute, its key, the currency and their
links too. For a formula, include the expression and version links it uses.

The Subject catalog service grants access when it creates public records.
For imported offers, export the intended RBAC permissions with the records.
Seed resolves the IDs in those paths on the destination. Keep bank tariffs
private. Verify the quote as a guest before placing an order.

### One-time services

To price a one-time service, select its SKU in **Products → Edit → Details and prices → Store offer**. Open **Pricing formula** and select **Per action** or **Fixed price for the result**. The offer saves the mode in `settings.workPaymentMode`. Select the service funnel on the store product. The selection applies to its open SKUs in that store.

For **Fixed price for the result**, choose the currency and enter one positive result price. The price and its currency come from the SKU's existing price attribute. If the SKU has several prices, use **Details and prices** to retain the one for the result. The invoice stage sends the customer a protected draft and opens checkout at the current SKU price. Subsequent catalog edits leave the issued invoice amount intact. The store pays for revisions after settlement.

### Usage pricing for an agent service

1. Select **Per action**. The editor saves a checkout price of zero in USD.
2. Enter the reserve per request in USD. The value comes from the Store attribute `work_request_reserve_usd`. The framework brief reserves 2 USD.
3. Set the offer formula and any Store coefficients it uses. The markup comes from the Store attribute `work_markup_percent`. With `provider_usd * (1 + work_markup_percent / 100)` and a 20% markup, the customer pays $1.20 for $1.00 of work.
4. Each new Execution reads the current formula and Store coefficients, including on an open order. A formula such as `provider_usd * 1.5` sets a rate specific to that SKU. The store pays the executor in USD. The final price can exceed the reserve.

The storefront and chat show USD per million model tokens for input, output and supported cache operations. The buyer’s USD wallet funds measured usage. Numeric literals use a decimal point. A metered tariff must be proportional to provider cost and equal zero when that cost is zero.

The relation service assembles quote and address-suggestion data through injected CRUD readers. The reservation service supplies held quantities. Catalog traversal, attribute grouping and quote rules belong to services; the repository provides ordinary persistence. The bootstrap composes these services without initializing their REST apps.

The offer owns its currency prices through `stores-to-products-to-attributes`. Use the `price` key and link the attribute to exactly one Billing currency. For physical goods sold by the unit, set the unit price and currency. The cart multiplies the price by the quantity of that SKU. For example, three units at 900 RUB cost 2,700 RUB. This works without creating formula or version attributes. An offer can declare its own tariff with `price_formula` and `formula_version`. Existing non-metered product formulas continue to supply a shared default through `products-to-attributes`. In the classic admin panel, open the associated Ecommerce Attribute and enter the expression once in **Formula**. The `price_formula` key selects that field for every language. The separate version attribute identifies the revision used in order quotes. Store attributes supply named tariff coefficients. A road delivery can use `dispatch_fee + rate_per_km * distance_km`. An assembly service can charge for `serviced_qty` or a percentage of `serviced_subtotal`.

### Formula parameters

| Parameters                                                                                                   | Source and units                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `unit_price`, `quantity`                                                                                     | Offer price per unit in the selected currency and the main product quantity from the cart. Metered work uses `0` and `1`.         |
| `serviced_qty`, `serviced_subtotal`                                                                          | Number of main-product units covered by the selected service and their share of the main product charge in the selected currency. |
| `distance_km`                                                                                                | Road distance from the configured shipping origin to the buyer’s address, in kilometres.                                          |
| `length_cm`, `width_cm`, `height_cm`, `weight_kg`                                                            | Outside dimensions and gross weight from the main offer when it has one package type.                                             |
| `package_1_length_cm`, `package_1_width_cm`, `package_1_height_cm`, `package_1_weight_kg`, `package_1_count` | Values for a specific package type in the main offer. Number package types from 1. The count is per unit of the main product.     |
| `total_weight_kg`, `total_volume_cm3`                                                                        | Gross weight and total outside volume for all packages across the ordered quantity.                                               |
| `provider_usd`                                                                                               | Measured provider cost in USD for an agent run.                                                                                   |
| `work_markup_percent`                                                                                        | Numeric store attribute. Zero passes through the provider cost. A value of 20 adds 20% and 100 doubles the customer price.        |

Formulas can also reference a numeric attribute of the store. Use a key
that starts with a lowercase letter and contains only lowercase letters, digits
and underscores. Save the numerical rate for the currency used by the formula.
For a key ending in `_percent`, you can save a rate without a currency. A rate
for the selected currency takes precedence. Divide a percentage rate by
`100` when using it as a multiplier.

### Delivery and inventory

Delivery and add-on options belong to the Product. The quote reads links attached to any offer for the same Product, including archived source offers, and returns the same contractor choices across its SKUs. Active service targets remain subject to their stock, currency, provider and region rules. Offers with the same contractor, service configuration and tariff share one option with `compatibleOfferIds`. Distinct contractors, configurations or tariffs give the buyer separate choices. Existing selections keep their exact accepted service offer IDs when the buyer changes the main SKU.

Service options include `pricePreview` in the requested currency. A fixed preview gives the exact charge. A variable preview gives a starting amount for the current merchandise quantity, package and applicable rate. The server publishes it when the tariff inputs establish a lower bound and a valid selection attains that amount. With insufficient inputs, the cart shows “Calculated” until an exact charge is available. Selecting a service displays its actual server charge beside its name and adds it to the itemized receipt.

A shipping option includes its tariff basis. For a fixed tariff, the quote also gives its charge in the requested currency before an address is entered. A distance tariff uses the verified road distance in the selected delivery charge. Other formulas can depend on product quantity, value or packaging. The offer’s configured regions describe its delivery area. An empty list leaves coverage unspecified.

For store pickup, the buyer collects the order at the store selected for the primary product. A pickup quote requires no destination address.

Offer settings hold the delivery method, regions, origin, quote lifetime and package list. Each package has a count per unit and outside dimensions in centimetres, with gross weight in kilograms. Missing inputs disable the affected tariff. Set `DELIVERY_ROUTING_PROVIDER` on the API and supply the adapter credential (`GEOAPIFY_API_KEY` for Geoapify). A project can override `resolveDeliveryRouting()` in the relation’s `startup` service. Pass its named adapter map to `deliveryRouting(adapters)` to select a provider from the same environment setting. Each adapter implements `geocode(address)` and `distance(origin, destination, profile)` and returns road distance in metres.

An offer with no `stock_quantity` link has unlimited stock. A present link supplies an integer from zero. Available stock is this quantity minus outstanding reservations. Carts display availability. Preparing an invoice reserves the items, successful settlement consumes them once, and a definitive cancellation releases the hold.

Adapters may also implement `suggestAddresses(query, language, regionIds, signal)`, returning `{ suggestions: string[], attribution?: { label, url }[] }`. The public `POST /api/ecommerce/stores-to-products/:uuid/address-suggestions` operation accepts a search string of 3–500 characters and a two-letter language code for a public shipping service offer. Its client and server SDK operation is `api.addressSuggestions`. An adapter with no autocomplete method returns an empty list and the address field accepts manual entry. The configured offer supplies the region restrictions. Geoapify uses its autocomplete endpoint and returns at most five formatted, distinct matching addresses with provider and data-source attribution.

The RBAC Subject checkout's `DeliveryAddress` component calls this SDK operation
after the buyer types at least three characters and pauses for 300 ms. It passes
the selected shipping service's `stores-to-products.id`. Selecting a suggestion
updates the checkout's address field; manual entry remains available. The quote
service geocodes the submitted address when the tariff needs regional coverage
or road distance, and checks any configured region restrictions. The suggestion
operation only returns address text and attribution. Checkout saves the buyer's
completed selection through its separate Subject operation.

SPS sends the search text in a POST body. Responses use `Cache-Control: private, no-store`. The client hook forwards cancellation, disables automatic retries and removes its query when the field unmounts. Render the returned attribution links near the suggestions: [Geoapify's terms](https://www.geoapify.com/terms-and-conditions/#attribution) require OpenStreetMap attribution and Geoapify attribution on the Free plan.

Quote and address-suggestion POSTs are read operations. Their JSON bodies keep
addresses out of request URLs and support a quote's service selections. The
handlers set `READ_ONLY_OPERATION_CONTEXT_KEY` so HTTP mutation middleware does
not broadcast changes, invoke observer pipelines or store a mutation action.
Both handlers still validate the request and execute their services. Actual
cart changes belong to the Subject operations; database Consistency continues
to track committed writes independently of this HTTP classification.

`api.quote` on both relation SDKs returns the component charges, amount, selectable services and currencies, availability, expiry and a version for confirmation. A quote with issues has a null amount. An explicitly free tariff returns zero. The private preview accepts quantity, currency, destination and selected service quantities. `selectedServices` returns the authoritative choices even when a missing shipping address prevents a charge. With no explicit fulfillment choice, the server selects the cheapest available method in the requested currency. It compares exact charges when their inputs are available and verified starting amounts while a shipping address is missing. A method without a verified amount ranks after priced choices. An explicit valid choice stays selected.

A configured fulfillment method must be selected, including a sole paid method. A shipping tariff that requires an address stays incomplete until the buyer provides one. A product with no delivery links uses its normal fulfillment without an extra charge. Configured methods that are all out of stock, outside their service area, invalid or unavailable in the selected currency block purchase. A selected out-of-area method remains in the options so the buyer can correct its address.

For a later subscription period, the owning Order verifies the paid source invoice and immutable purchase snapshots, including earlier periods when necessary. A paid first-only fulfillment does not recur. The private `fulfilledLineIds` service option carries this result through totals, quote batches and locked validation. The read-only response field `fulfillmentAlreadySatisfied` tells the client that this period needs no new fulfillment choice. The server derives this field from the order. Ordinary carts require their configured fulfillment.

The primary charge includes `unitAmount`, calculated by the server from the product formula for one unit in the selected currency. Quantity-dependent package inputs are recalculated for one unit. A formula that cannot price one unit returns `null`. Older stored quotes may omit this field. Clients show an older charge's amount as a unit price only when its quantity is one. Receipts use each charge's `amount` and the quote total. Display-only `unitAmount` is excluded from the quote version.

The quote returns `productKind` from the Product. For `deposit`, the seller is
the bank that services the buyer’s personal account. The selected account stays
the same when the buyer changes currency. The bank does not spend its exchange
reserve on this payment.

On upgrade, the Store offer migration moves the former deposit setting to
`Product.kind` and preserves the Product, offers and order references. If the
same Product has both deposit and ordinary offers, separate them before
retrying the upgrade.

The demo deposit offer uses one kopeck per unit for RUB. To offer USD deposits on the same product, link a second price of 0.01 to USD and publish its read permissions as described in [Checking a public price](#checking-a-public-price). Verify both prices as a guest. The customer selects the payment currency, enters the amount and chooses a personal wallet serviced by the seller. Changing the currency preserves the number entered. Payment confirmation credits the selected currency, creating the wallet’s currency link on first credit. A deposit requires a payment provider that accepts the chosen currency. An exchange uses the bank’s published rate and available reserves.

Export these associations with the normal dump and load them with the normal
seed; the relation's seed configuration remaps both endpoint IDs.

## Variants

- `provider` records identify the fulfillment store for a linked service.
- `default`: renders the related product using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

## Bank offers

The bank publishes terms for its service SKU in the Store offer editor or through the Subject SDK. For a transfer it selects one currency. For an exchange it selects a base currency and a quote currency. Each bid or ask gives the price of one unit of the base currency in the quote currency. Omitting a side closes it to new quotes.

A direct transfer uses one currency and the sender’s servicing bank. Another customer must use that bank. The bank’s own wallet can receive funds through its active `bank-settlement` assignment in the transfer currency without a separate servicing link. A servicing link to a different bank blocks the transfer. Confirmation locks and checks the quoted assignments again. This rule applies only to direct transfers. Checkout, company funding, payouts and exchange retain their own requirements.

The recipient can receive a transfer or exchange in a currency the wallet has never held. Quoting the operation leaves balances unchanged. On confirmation, Billing creates the missing wallet–currency link and credits the net amount in the same transaction.

A bid pays out the quote currency. An ask pays out the base currency. When the settlement wallet has no available funds in the outgoing currency, the account overview reports the published price under `suspended`. The form explains the pause and disables the exchange. Quotes exclude that direction until the bank replenishes the reserve. Same-currency transfers remain available. Confirmation checks the full amount against the current balances.

Each publication creates an Ecommerce Attribute with the publication time in `datetime` and the rates, fees, quote lifetime and optional expiry in `bankPrice`. The quote’s `versionId` identifies this Attribute. The existing offer-to-attribute relation links it to the SKU. A published SKU stays with its issuing Store and service. The attribute-to-currency relation identifies the base and quote currencies. For a transfer the single currency link identifies both sides. Publishing a new price appends an attribute. The next publication time marks the end of the preceding price. To correct a published rate, publish a replacement on the same offer. Issued quotes keep the version used to price them. A published price alone does not prevent an administrator from moving a store, product or currency to the trash. Restoring it brings back the original price history. PostgreSQL rejects permanent removal when the foreign key cascade would erase a published price’s offer or currency links.

The bank saves an issued quote on an Ecommerce Order. Confirmation reads that quote, checks its deadline and wallet assignments, posts the wallet movements, and records the receipt in one transaction. A later publication affects new quotes. Confirming a previously accepted quote with the same operation key returns its receipt. A confirmed exchange also appears in order history.

Each tariff specifies fixed or percentage charges, their payer, currency side and refund policy. A percentage uses the principal quantity on the tariff's chosen side. Entering an exact debit fixes the total taken from the source wallet. Entering an exact credit fixes the recipient's net amount. The quote returns the principal, charges, debit and credit as exact decimal strings. The bank delivers whole target minor units covered by the published price. At an ask of 91 RUB per USD, receiving exactly 10 USD costs 910 RUB before fees. Each percentage fee is rounded separately to the nearest minor unit, with halves rounded up. The server rejects an exact result that the currency increments cannot represent.

A banking SKU uses the published price throughout its history. Retail quotation returns `bank_quote_required` for this SKU and directs the caller to bank quotation.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Order transaction allocations](../orders-to-billing-module-transactions/README.md)
