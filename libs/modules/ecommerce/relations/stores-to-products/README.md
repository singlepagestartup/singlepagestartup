# Ecommerce Stores to Products Relation

## Purpose

Each record is a seller’s offer for one Product. The generated `sku` identifies the offer. `configurationKey` groups comparable offers for the same product configuration.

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

To price a one-time service, select its SKU in **Products → Edit → Details and prices → Store offer**. Open **Pricing formula** and select **Per action** or **Fixed price for the result**. The offer saves the mode in `settings.workPaymentMode`. Configure the service workflow for the same SKU. The Order captures the terms when the buyer places it.

For **Fixed price for the result**, choose the currency and enter one positive result price. The price and its currency come from the SKU's existing price attribute. If the SKU has several prices, use **Details and prices** to retain the one for the result. The Order uses the agreed price after the buyer accepts the result, or when work that produces no file completes. The store can configure a USD reserve for its own work costs.

### Usage pricing for an agent service

1. Select **Per action**. The editor saves a checkout price of zero in USD.
2. Enter the reserve per request in USD. The value comes from the Product attribute `work_request_reserve_usd`. The framework brief reserves 2 USD.
3. Enter the store's percentage markup and the offer formula. The markup comes from the Store attribute `work_markup_percent`. With `provider_usd * (1 + work_markup_percent / 100)` and a 20% markup, the customer pays $1.20 for $1.00 of work.
4. The Order stores the reserve, formula, and markup accepted by the buyer. Each paid execution charges the buyer according to that formula. The store pays the executor in USD. The final price can exceed the reserve.

The storefront and chat show USD per million model tokens for input, output and supported cache operations. The order captures the offer terms, and the buyer’s USD wallet funds measured usage. Numeric literals use a decimal point. A metered tariff must be proportional to provider cost and equal zero when that cost is zero.

Orders that already use a published approval or postpayment workflow keep their recorded terms. An offer marked `settings.closedForNewOrders` remains accessible through its existing orders. The optional `settings.fullTextDraftPreview` flag lets those buyers read a generated text draft while the original follows the order’s settlement terms.

The relation service assembles quote and address-suggestion data through injected CRUD readers. The reservation service supplies held quantities. Catalog traversal, attribute grouping and quote rules belong to services; the repository provides ordinary persistence. The bootstrap composes these services without initializing their REST apps.

The offer owns its currency prices through `stores-to-products-to-attributes`. Use the `price` key and link the attribute to exactly one Billing currency. For physical goods sold by the unit, set the unit price and currency. The cart multiplies the price by the quantity of that SKU. For example, three units at 900 RUB cost 2,700 RUB. This works without creating formula or version attributes. An offer can declare its own tariff with `price_formula` and `formula_version`. Existing non-metered product formulas continue to supply a shared default through `products-to-attributes`. In the classic admin panel, open the associated Ecommerce Attribute and enter the expression once in **Formula**. The `price_formula` key selects that field for every language. The separate version attribute identifies the revision used in order quotes. Store attributes supply named tariff coefficients. A road delivery can use `dispatch_fee + rate_per_km * distance_km`. An assembly service can charge for `serviced_qty` or a percentage of `serviced_subtotal`.

### Formula parameters

| Parameters                                                                                                   | Source and units                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit_price`, `quantity`                                                                                     | Offer price per unit in the selected currency and the main product quantity from the cart. Metered work uses `0` and `1`.                                             |
| `serviced_qty`, `serviced_subtotal`                                                                          | Number of main-product units covered by the selected service and their share of the main product charge in the selected currency.                                     |
| `distance_km`                                                                                                | Road distance from the configured shipping origin to the buyer’s address, in kilometres.                                                                              |
| `length_cm`, `width_cm`, `height_cm`, `weight_kg`                                                            | Outside dimensions and gross weight from the main offer when it has one package type.                                                                                 |
| `package_1_length_cm`, `package_1_width_cm`, `package_1_height_cm`, `package_1_weight_kg`, `package_1_count` | Values for a specific package type in the main offer. Number package types from 1. The count is per unit of the main product.                                         |
| `total_weight_kg`, `total_volume_cm3`                                                                        | Gross weight and total outside volume for all packages across the ordered quantity.                                                                                   |
| `provider_usd`                                                                                               | Measured provider cost in USD for an agent run.                                                                                                                       |
| `work_markup_percent` | Numeric store attribute. Zero passes through the provider cost. A value of 20 adds 20% and 100 doubles the customer price. |

Formulas can also reference a numeric attribute of the store. Use a key
that starts with a lowercase letter and contains only lowercase letters, digits
and underscores. Save the numerical rate for the currency used by the formula.
For a key ending in `_percent`, you can save a rate without a currency. A rate
for the selected currency takes precedence. Divide a percentage rate by
`100` when using it as a multiplier.

### Delivery and inventory

Delivery and add-on options belong to the Product. The quote reads links attached to any offer for the same Product, including archived source offers, and returns the same contractor choices across sellers. Active service targets remain subject to their stock, currency, provider and region rules. Offers with the same contractor, service configuration and tariff share one option with `compatibleOfferIds`. Distinct contractors, configurations or tariffs give the buyer separate choices. Existing selections keep their exact accepted service offer IDs when the main seller changes.

Service options include `pricePreview` in the requested currency. A fixed preview gives the exact charge. A variable preview gives a starting amount for the current merchandise quantity, package and applicable rate. The server publishes it when the tariff inputs establish a lower bound and a valid selection attains that amount. With insufficient inputs, the cart shows “Calculated” until an exact charge is available. Selecting a service displays its actual server charge beside its name and adds it to the itemized receipt.

A shipping option includes its tariff basis. For a fixed tariff, the quote also gives its charge in the requested currency before an address is entered. A distance tariff uses the verified road distance in the selected delivery charge. Other formulas can depend on product quantity, value or packaging. The offer’s configured regions describe its delivery area. An empty list leaves coverage unspecified.

For store pickup, the buyer collects the order at the store selected for the primary product. Changing the seller changes the collection store. A pickup quote requires no destination address.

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

The public `wallet-rub-deposit` offer uses one kopeck per unit. The customer enters an amount in rubles and kopecks and chooses a wallet serviced by the bank. The external payment confirmation credits that wallet. Exchange into USD is a separate bank operation. The customer reviews the published rate, fees and amounts before confirming it.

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

Each publication creates an Ecommerce Attribute with the publication time in `datetime` and the rates, fees, quote lifetime and optional expiry in `bankPrice`. The quote’s `versionId` identifies this Attribute. The existing offer-to-attribute relation links it to the SKU. A published SKU stays with its issuing Store and service. The attribute-to-currency relation identifies the base and quote currencies. For a transfer the single currency link identifies both sides. Publishing a new price appends an attribute. The next publication time marks the end of the preceding price. To correct a published rate, publish a replacement on the same offer. Issued quotes keep the version used to price them. PostgreSQL prevents a parent delete from cascading through a published price’s offer and currency links. Unused currencies and ordinary catalog links keep their usual deletion behavior.

The bank saves an issued quote on an Ecommerce Order. Confirmation reads that quote, checks its deadline and wallet assignments, posts the wallet movements, and records the receipt in one transaction. A later publication affects new quotes. Confirming a previously accepted quote with the same operation key returns its receipt. A confirmed exchange also appears in order history.

Each tariff specifies fixed or percentage charges, their payer, currency side and refund policy. A percentage uses the principal quantity on the tariff's chosen side. Entering an exact debit fixes the total taken from the source wallet. Entering an exact credit fixes the recipient's net amount. The quote returns the principal, charges, debit and credit as exact decimal strings. The bank delivers whole target minor units covered by the published price. At an ask of 91 RUB per USD, receiving exactly 10 USD costs 910 RUB before fees. Each percentage fee is rounded separately to the nearest minor unit, with halves rounded up. The server rejects an exact result that the currency increments cannot represent.

A banking SKU uses the published price throughout its history. Retail quotation returns `bank_quote_required` for this SKU and directs the caller to bank quotation.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Order transaction allocations](../orders-to-billing-module-transactions/README.md)
