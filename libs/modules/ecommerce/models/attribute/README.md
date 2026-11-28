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
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Upgrading saved pricing formulas

The Attribute migration keeps the `price_formula` key and its existing links. The standard seed applies the same upgrade after loading Ecommerce relations. A dump can contain older attributes without a `formula` field alongside attributes and keys that already use it.

The upgrade copies the previous English expression into `formula`. If English is blank, it copies the only distinct nonblank expression across the remaining languages. A saved native expression takes precedence.

If there are several different expressions and no English or native expression, the upgrade reports the attribute's slug and ID. Open that attribute in Admin and set its formula before quoting the product. The upgrade retains conflicting translations and strings shared with another attribute key.

## Variants

- `default`: renders the selected attribute field value and its currency if linked.
- `find`: data-fetch wrapper for querying attributes.
- `admin-form`: admin create/edit form for attribute values.
- `admin-select-input`: admin select input for choosing an attribute.
- `admin-table`: admin table listing attributes.
- `admin-table-row`: admin row showing attribute fields.
