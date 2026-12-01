# Ecommerce Attribute Model

## Purpose

Attributes store translated descriptions, typed values, and pricing formulas for products and stores.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `number`: numeric value.
- `boolean`: boolean value.
- `date` represents a calendar day. The admin form sends the selected day at midnight UTC and displays its UTC date in every time zone. API clients can send `YYYY-MM-DD` for a calendar day.
- `datetime` represents an instant. The admin form displays the date and time in the user’s local time zone.
- `string`: localized string value.
- `formula` holds a language-independent pricing expression such as `unit_price * quantity`. The `price_formula` key selects this field. Use `null` when the attribute has no expression.
- A bank price attribute uses `datetime` for its publication time and `bankPrice` for the bid, ask and service terms. Its offer and currency links identify the SKU and price units. Publishing another price preserves the previous attribute.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Seeding pricing formulas

Save the expression in `Attribute.formula` and select `formula` in the
`price_formula` key's `field`. The standard seed loads the saved attribute,
key and product links from their repository snapshots.

## Variants

- `default`: renders the selected attribute field value and its currency if linked.
- `find`: data-fetch wrapper for querying attributes.
- `admin-form`: admin create/edit form for attribute values.
- `admin-select-input`: admin select input for choosing an attribute.
- `admin-table`: admin table listing attributes.
- `admin-table-row`: admin row showing attribute fields.
