# Ecommerce Stores to Products to Attributes Relation

## Purpose

Links store-product relations to attribute values for store-specific product attributes.

## Reading an offer's attributes

Use the relation SDK's `find` with an equality filter on `storesToProductsId`
for the selected offer. The public collection GET returns link metadata
(ID, timestamps and order), which can include IDs of restricted links.
The SDK reads each link by ID and omits inaccessible records. Read each
value with the Attribute SDK's `findById`. Restrict both the link and
the Attribute when a value belongs to a specific audience.

The product overview shows product attributes and the quoted offer price.
It does not list other offer attributes. Changing an offer attribute requires
the corresponding Subject action Permission and current store ownership.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `storesToProductsId`: linked store-product relation ID.
- `attributeId`: linked attribute ID.

## Variants

- `default`: renders the related attribute using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
