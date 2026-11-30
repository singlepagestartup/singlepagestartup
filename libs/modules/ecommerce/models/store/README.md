# Ecommerce Store Model

## Purpose

Stores represent collections of products with localized metadata and attributes.

Seller rates such as `dispatch_fee` and `rate_per_km` are Store attributes. An offer links a Store to a Product and owns the price and stock for that configuration. Store variants `service` and `delivery` identify service and delivery businesses.

The project consultant uses the store marked `primary`. If no store is marked, a single `default` store serves as the storefront. When several ordinary stores exist, select the main one in the store editor. Only one store can be primary.

`GET /api/ecommerce/stores/primary/products` lists its retail offers for physical goods, digital products and standalone services. Use a visible store’s UUID in place of `primary` to read its own catalog. RBAC controls guest access through separate GET permissions for `/api/ecommerce/stores/primary/products` and `/api/ecommerce/stores/:uuid/products`.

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
