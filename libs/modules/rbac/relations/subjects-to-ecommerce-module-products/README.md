# RBAC Subjects to Ecommerce Module Products Relation

## Purpose

Links subjects to ecommerce products.

`variant="owner"` grants editing rights to a standalone Product. Once a
[Store offers the Product](../../../ecommerce/relations/stores-to-products/README.md#product-management),
the Store’s current owners manage it, even if all its SKUs are archived.
A former owner cannot edit it through a personal link. Administrators
retain their direct CRUD access.
Existing `default` associations retain their presentation and purchase behavior.
The admin form writes this relation through its own SDK. The API checks the
caller’s permission for the requested method and relation route.

The `store-expert` variant assigns a product to an AI Subject. Customer work selects the assigned Subject among the employees of the store that published the offer. Its Social profile supplies the employee’s description and knowledge.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `subjectId`: linked subject ID.
- `ecommerceModuleProductId`: linked product ID.

## Variants

- `default`: renders the related product using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
