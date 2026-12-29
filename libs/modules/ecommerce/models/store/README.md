# Ecommerce Store Model

## Purpose

Stores represent collections of products with localized metadata and attributes.

Seller rates such as `dispatch_fee` and `rate_per_km` are Store attributes. An offer links a Store to a Product and owns the price and stock for that configuration. Store variants `service` and `delivery` identify service and delivery businesses.

The project consultant uses the store marked `primary`. If no store is marked, a single `default` store serves as the storefront. When several ordinary stores exist, select the main one in the store editor.

Only one active store can be primary. Moving it to trash frees that role and keeps its slug reserved. If another store is already primary, restoring the original returns a conflict and leaves both stores unchanged. Choose a different variant for the replacement or move it to trash before restoring the original.

During seed, deletions in the Store dump apply before replacements. Importing a second active primary store without removing or reclassifying the first one still fails.

`GET /api/ecommerce/stores/:uuid/products` returns each product available from the visible store with that UUID, together with its selected offer. Physical goods, digital products and standalone services share this endpoint. The GET permission for this path controls guest access in RBAC.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.
- `title`: localized title.
- `shortDescription`: localized short description.
- `description`: localized long description.

## Variants

- `default`: store card with attributes and description.
- `header-default` displays the store’s localized name above the navigation supplied by its parent.
- `overview-default`: overview card wrapper for store pages.
- `service`, `delivery`: saved Store classification strings with the default card presentation.
- `product-price-default`: reads `stores-to-products.find` and `quote`, resolves the currency through its SDK and passes the result to Product `price-default`. Client and server readers share that result contract. The shared record reader cannot express these dependent operations. Supply a loaded `product`, with optional `storeId`, `offerId`, quantity and currency. Without an explicit offer, the reader uses the earliest eligible Store–Product link by creation time, with the link ID breaking ties. A store page limits that choice to its own offers. Catalog cards display the store name and its quoted price for one unit.
- `find`: data-fetch wrapper for querying stores.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing a store.
- `admin-table`: admin table listing stores.
- `admin-table-row`: admin row showing store fields.

## Guest Markdown prices

The Ecommerce catalog, category and product detail placements and RBAC product and service
widgets use the Store Markdown price reader in
`frontend/markdown/src/lib/singlepage/offer-price.ts`. For a guest document it
selects the same open offer and first supported currency as the catalog's
one-unit price display. If the offer is missing, closed or inaccessible, the
placement shows an unavailable price. It never substitutes a Product price
attribute. The reader publishes only the amount, currency, subscription interval
when applicable, public store label and availability. Metered work retains
its usage-billing label. Bank quotes, tariff formulas, account selections,
personal discounts, and cart totals are outside this guest price projection.

The document context reuses identical Store and Currency collection reads.
The default document limits allow 160 graph and collection reads, plus 128
read-only pricing requests. Each quote call counts toward the second limit.
A catalog price normally requires two quote calls per selected offer.
