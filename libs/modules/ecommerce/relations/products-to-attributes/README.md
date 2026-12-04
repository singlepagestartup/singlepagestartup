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

- Existing `wallet-million-token-price` records identify a credit used by historical wallet-token purchases.
- `default`: renders the related attribute using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
