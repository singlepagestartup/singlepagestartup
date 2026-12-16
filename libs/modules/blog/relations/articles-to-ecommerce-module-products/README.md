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

Each `access` link identifies one product offered for a managed publication.
An article can offer several products from the same author profile. Each
product can unlock several articles. Readers see the public offers. The
publication service assigns each product role to exact permissions for
the continuation records. A role for a different product grants no access
unless the administrator explicitly assigns it to the same resource.
