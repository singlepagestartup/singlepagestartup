# Blog Articles to Ecommerce Module Products Relation

## Purpose

Links blog articles to ecommerce products for cross-promotions and embedded product lists.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `articleId`: linked article ID.
- `ecommerceModuleProductId`: linked product ID.

## Variants

- `default`: renders the related product using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

## Subscription presentation

The subscription variant presents a linked subscription Product. It does not
establish an API access policy for the Article or its Widget descendants.
The current article example checks access in its RBAC frontend composition.

The `access` variant identifies the product offered for a managed publication.
A reader may follow this public link to the product. RBAC checks the selected
role and exact permissions again on private content requests. Several articles
of the same author profile can point to the same product. The author workspace
accepts one access product per article.
