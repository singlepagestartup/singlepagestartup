# RBAC Permissions to Billing Module Currencies Relation

## Purpose

Each row specifies a Permission’s billing requirement in a Billing Currency. Permission resolution returns the configured requirements with the matched API route.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `permissionId`: linked permission ID.
- `billingModuleCurrencyId`: linked Billing Currency ID.
- `amount`: amount configured for this permission in the linked currency.

## Variants

- `default`: renders the related currency using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
