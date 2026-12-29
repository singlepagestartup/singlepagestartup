# Ecommerce Product Model

## Purpose

Products represent sellable items with localized content, attributes, and media attachments.

The Product’s `kind` determines what the buyer receives. Built-in kinds include
`physical`, `digital`, `service` and `deposit`. Projects may add other kinds in
Startup. The `type` field selects one-time or subscription billing.

For a wallet deposit, set `kind` to `deposit` and `type` to `one_off`. The
administrator sets the seller and prices through the store offer. Each price
links to a currency. A confirmed external payment credits the buyer’s selected
personal account in the paid currency. All offers for that Product share this
behavior. Keep ordinary goods on a separate Product.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `kind`: nonempty product classification (default: `physical`). The admin Product form saves the Product through its model SDK.
  A seller can create a Product and its first offer together. All SKUs belong to
  [one Store](../../relations/stores-to-products/README.md#product-management).
  Each current owner of that Store can manage the Product.

Both admin forms accept custom values.

- `type`: product type (default: `one_off`).
- `singleUnitPerOrder` limits the product to one unit per order across store
  offers. It defaults to `false` and can be set in product forms and through
  the Product SDK.
- `slug`: URL-friendly unique identifier.
- `title`: localized title.
- `shortDescription`: short description, optional in every language.
- `description`: localized long description.
- `adminTitle`: title used in admin UI.

## Variants

- `default`: product card with media, attributes, and short description.
- `customer-order-line` shows the saved product title, quantity and line amount. Supply `coverUrl` and a public product slug when available. The entire row links to the catalog item, with the cover and name on the left and the quantity and line amount on the right. An archived item still displays its purchase details.
- `overview-default`: detailed product overview with media and attributes. Both card variants accept a `priceSlot` for a store’s unit price. Supplying the slot hides Product price attributes from the displayed characteristics.
- `price-default`: reads Product price attributes for `billingModuleCurrencyId`. When `calculatedPrice` is supplied, presents that amount, currency, status and issues exclusively, including unavailable or pending results. Store `product-price-default` supplies this calculated result; Product does not read incoming Store relations.
- `cart-default`: compact product row with the first ordered default media, product link and slots for cart actions. The owning RBAC cart supplies quantities and authorized order totals.
- `currency-toggle-group-default`: currency selector based on price attributes.
- `find`: data-fetch wrapper for querying products.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing a product.
- `admin-table`: admin table listing products.
- `admin-table-row`: admin row showing product fields.

## Product details for operators

The server SDK calls `findByIdPopulate({ id })` at
`GET /api/ecommerce/products/:id/populate`. The response contains the
Product, its attribute links, currencies and linked files. The route requires
operator access in the default installation. A project that grants the route
also needs GET permissions for the Product and the included records. An
unavailable Product returns 404. Hidden Attributes are skipped.

## Record metadata and publication

`metadata` is a general JSONB object, default `{}`, with a limit of 64 KiB
and ten levels of nesting. Both admin forms provide a JSON editor. Arbitrary
JSON sections are public model data and must contain only public information.
Prices, permissions, relations and publication state retain their own fields.

[Host Page](../../../host/models/page/README.md#seo-operations) owns SEO settings.
The linked Metadata template can use `[ecommerce.products.title]` and `[ecommerce.products.shortDescription]` to
read the Product's localized content fields. Existing arbitrary JSON sections
are preserved. SEO masks for `metadata.seo` and `metadata.seoDisplay` are
reserved for Host Page.

Updates send the entire preserved object plus `_expectedMetadata` containing the previous
object. The API performs an atomic compare-and-update and returns 409 if another
editor changed it. Reload before retrying. API/SDK/MCP callers should read the
current object, merge their intended section and supply `_expectedMetadata`.
Updates without this guard retain the ordinary full-field replacement behavior.

The `hidden` variant makes a primary public route return 404 and removes the
record from public lists/counts and sitemap. Admin access remains subject to
RBAC. Changing presentation variants does not rename saved values.

## Guest Markdown price attributes

A standalone Product card in a Blog article or Social profile can publish a numeric `price` attribute
when its key declares type `price`, field `number`, and the attribute has
exactly one guest-readable currency link. Store-aware cards and details
publish the Store's anonymous offer quote. Sold and hidden products do not
publish a purchasable price.

Standalone cards batch the attributes, keys and currencies of
guest-readable products. Each linked collection is paginated within the
document's existing row and read limits.
