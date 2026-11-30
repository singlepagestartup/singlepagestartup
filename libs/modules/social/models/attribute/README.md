# Social Attribute Model

## Purpose

Attributes store typed values associated with social profiles and entities.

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
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Variants

- `default`: renders the selected attribute field value.
- `find`: data-fetch wrapper for querying attributes.
- `admin-form`: admin create/edit form for attribute values.
- `admin-select-input`: admin select input for choosing an attribute.
- `admin-table`: admin table listing attributes.
- `admin-table-row`: admin row showing attribute fields.
