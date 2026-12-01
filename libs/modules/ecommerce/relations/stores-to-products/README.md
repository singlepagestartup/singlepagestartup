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

For a commissioned service, the seller can choose **After accepting the result** in the offer editor and configure an individual-service CRM funnel for that offer. The offer stores this choice in `settings.requiresResultAcceptance`. The cart opens the order discussion while the work is in progress. Once the buyer accepts a version, checkout uses its agreed price and currency. Other offers keep their usual checkout terms.

### Usage pricing for an agent service

1. In the seller workspace select **Products → Edit → Details and prices → Store offer**. Choose the SKU and save a checkout price of `0` in the wallet currency. The offer owns this numeric price through `stores-to-products-to-attributes`.
2. Select the offer and open **Pricing formula**. Enter the expression once. The offer owns the formula through `stores-to-products-to-attributes`. Include `provider_usd` to charge for measured work. For example, `provider_usd * topup_tokens / topup_usd * 2` charges twice the provider cost in wallet currency.
3. Assign the same wallet currency to the funded CRM stages, choose the order formula and publish. The zero checkout price identifies the wallet currency for this offer. Each metered offer has one such price. A separate offer for the same product can have its own fixed price.

RBAC Subject captures the formula and its store coefficients for the order. The per-token rates shown before ordering and the charge for a run use the same evaluator. The Agent records provider usage and its cost in USD. The reference wallet top-up supplies the Token/USD exchange rate. Input, output and supported cache operations have separate rates.

Use a decimal point in numeric literals. In a usage formula,
`provider_usd * topup_tokens / topup_usd` gives the provider cost in Tokens.
Appending `* 2` charges twice that amount, `* 0.2` charges 20% of it, and
`* 1.2` adds 20%. The work charge must be proportional to `provider_usd` and
equal zero when the provider cost is zero.

Orders that already use a published approval or postpayment workflow keep their recorded terms. An offer marked `settings.closedForNewOrders` remains accessible through its existing orders. The optional `settings.fullTextDraftPreview` flag lets those buyers read a generated text draft while the original follows the order’s settlement terms.

The relation service assembles quote and address-suggestion data through injected CRUD readers. The reservation service supplies held quantities. Catalog traversal, attribute grouping and quote rules belong to services; the repository provides ordinary persistence. The bootstrap composes these services without initializing their REST apps.

The offer owns its currency prices through `stores-to-products-to-attributes`. Use the `price` key and link the attribute to exactly one Billing currency. For physical goods sold by the unit, set the unit price and currency. The cart multiplies the price by the quantity of that SKU. For example, three units at 900 RUB cost 2,700 RUB. This works without creating formula or version attributes. An offer can declare its own tariff with `price_formula` and `formula_version`. Existing non-metered product formulas continue to supply a shared default through `products-to-attributes`. In the classic admin panel, open the associated Ecommerce Attribute and enter the expression once in **Formula**. The `price_formula` key selects that field for every language. The separate version attribute identifies the revision used in order quotes. Store attributes supply named tariff coefficients. A road delivery can use `dispatch_fee + rate_per_km * distance_km`. An assembly service can charge for `serviced_qty` or a percentage of `serviced_subtotal`.

### Formula parameters

| Parameters                                                                                                   | Source and units                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit_price`, `quantity`                                                                                     | Offer price per unit in the selected currency and the main product quantity from the cart. Metered work uses `0` and `1`.                                               |
| `serviced_qty`, `serviced_subtotal`                                                                          | Number of main-product units covered by the selected service and their share of the main product charge in the selected currency.                                       |
| `distance_km`                                                                                                | Road distance from the configured shipping origin to the buyer’s address, in kilometres.                                                                                |
| `length_cm`, `width_cm`, `height_cm`, `weight_kg`                                                            | Outside dimensions and gross weight from the main offer when it has one package type.                                                                                   |
| `package_1_length_cm`, `package_1_width_cm`, `package_1_height_cm`, `package_1_weight_kg`, `package_1_count` | Values for a specific package type in the main offer. Number package types from 1. The count is per unit of the main product.                                           |
| `total_weight_kg`, `total_volume_cm3`                                                                        | Gross weight and total outside volume for all packages across the ordered quantity.                                                                                     |
| `provider_usd`                                                                                               | Measured provider cost in USD for an agent run.                                                                                                                         |
| `topup_tokens`, `topup_usd`                                                                                  | Token amount and USD price from the reference wallet top-up. The `wallet-topup-rate` Product → Attribute relation selects the reference credit for the wallet currency. |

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

The framework seed includes seller prices for five token packages and the Pro subscription. The historical `website` product’s 510 and 590 amounts lack currency links. Assign a currency-specific price to its offer before selling it.

Each token package and Pro also offers two demo services from Single Page Shop. Accelerated electronic account credit costs 20 RUB or 0.25 USD. AI chat setup costs 50 RUB or 0.60 USD per selected unit. Accelerated credit is the configured fulfillment choice and its charge is included in the complete selection; AI chat setup is optional. These demo services do not perform external fulfillment. Their service Products use one-time billing, their offer links charge only the first subscription cycle, and neither needs a postal address. Both services accept either currency when the main offer supports it.

The demo services use the existing store, currency and attribute-key seeds. Their snapshots contain no Subject ownership records or local account references. Store owners can manage their offers through the catalogue; shared Product metadata remains subject to the Product ownership rules.

## Registration grants

An administrator can set `settings.initialGrant: true` on a Store–Product
association. During authentication the Subject creates one registration Order
per marked Store and Product. If two Stores issue the same Product, the buyer
receives two Orders, each with its own PaymentIntent and Invoice. Multiple
marked SKUs for the same Product in one Store count as one grant.

Registration uses the Product's zero-price attributes and their Billing
currencies. Subscriptions require a supported interval. Product top-up
attributes and role links determine the issued credits and access. Physical
Products need fulfillment and use the ordinary purchase flow. The registration
operation creates no stock reservation or shipping request.

Only an administrator or operator may enable or change this setting, edit a
configured Product's attributes or change its associations. Hidden offers do not
issue new grants. A saved registration Order records which Store issued the
Product. Re-enabling a grant at that Store preserves the original Order.
`initialGrantLegacyHistory: true` opts an internal Product into recognition of
its earlier private, zero-price bootstrap orders. Both flags require an
administrator. The standard Free association includes this migration setting;
leave it unset when ordinary purchases of a Product must remain separate from
registration grants. Recognition checks the single Product, Store, Currency and
zero settlement graph and preserves its saved IDs.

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

Publish the terms for one Store's service SKU with the Subject SDK's bank publication command. A transfer instrument specifies one currency. An exchange instrument specifies a Billing currency pair and offers a bid, an ask or both. Prices express quote currency per unit of base currency. An omitted bid or ask closes that side to new quotes. A reference observation may identify the source of a price and must belong to the same pair.

Publication closes the preceding version and records the new terms, publishing Subject, time, quote lifetime and optional `validUntil`. Each version preserves the issuing Store and SKU at publication. If the offer moves to another Store or its SKU changes, the bank must publish again before issuing new quotes. History queries can select the version valid at an instant or versions overlapping an interval. A posted receipt retains the accepted version and quoted amounts. A confirmed quote links to the receipt that owns its operation key and any exchange order ID. A quote issued before a replacement remains valid until its own confirmation deadline if its wallet assignments still apply.

Each tariff specifies fixed or percentage charges, their payer, currency side and refund policy. A percentage uses the principal quantity on the tariff's chosen side. Entering an exact debit fixes the total taken from the source wallet. Entering an exact credit fixes the recipient's net amount. The quote returns the principal, charges, debit and credit as exact decimal strings. The bank delivers whole target minor units covered by the published price. At an ask of 91 RUB per USD, receiving exactly 10 USD costs 910 RUB before fees. Each percentage fee is rounded separately to the nearest minor unit, with halves rounded up. The server rejects an exact result that the currency increments cannot represent.

A banking SKU uses the published price throughout its history. Retail quotation returns `bank_quote_required` for this SKU and directs the caller to bank quotation. Product price attributes and Billing reference observations cannot execute an exchange.

On installations with existing bank quotes, the migration compares stored confirmation keys and exchange order IDs with their receipts. A mismatch stops the migration and identifies the quote for reconciliation.

[Store wallet assignments](../stores-to-billing-module-wallets/README.md) · [Order transaction allocations](../orders-to-billing-module-transactions/README.md)
