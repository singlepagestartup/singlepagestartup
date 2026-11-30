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

- `wallet-topup-rate`: marks one top-up package per wallet currency as the reference for provider pricing. After purchase, the order credits the amount in its product’s `topup` attribute for each unit bought. For metered work, the offer formula reads `topup_tokens` from the marked attribute and `topup_usd` from the same product’s USD `price`. Other top-up packages can credit the same wallet currency.
- `default`: renders the related attribute using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
