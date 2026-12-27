# RBAC Roles to Ecommerce Module Products Relation

## Purpose

Links roles to ecommerce products for access control.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `roleId`: linked role ID.
- `ecommerceModuleProductId`: linked product ID.

## Variants

- `default`: renders the related product using its frontend variant.
- `permanent`: a confirmed one-off digital purchase keeps this Role after delivery. Use this variant for one-off digital products. Recurring and physical purchases follow the ordinary order lifecycle.
- `publication`: grants access to the articles linked to this product. A confirmed one-off purchase of any product kind keeps the role after delivery. Subscription access follows the paid period.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
