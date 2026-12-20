# CRM Widgets to Forms Relation

## Purpose

Links CRM widgets to forms for embedding form flows in widgets.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `orderIndex`: ordering index for display.
- `variant`: display variant.
- `className`: optional CSS class name.
- `widgetId`: linked widget ID.
- `formId`: linked form ID.

## Variants

- `default`: wraps the form supplied by Host in the relation’s own element. Without a child it loads and renders the related form using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
