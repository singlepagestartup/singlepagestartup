# Ecommerce Products to Attributes Relation

## Purpose

Links products to attribute values.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `productId`: linked product ID.
- `attributeId`: linked attribute ID.

## Variants

- `wallet-topup-rate`: selects the product’s credited `topup` attribute as the reference for that wallet currency. Set the attribute amount and its Billing currency. Add a `price` attribute with the purchase amount and currency to the same product. Provider charges in USD require one USD price. Each wallet currency has one reference.
- `default`: renders the related attribute using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
