# Website Builder Widgets To File Storage Module Files Relation

## Purpose

Attaches file storage assets to widgets.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant/style.
- `orderIndex`: ordering index for the relation.
- `className`: custom CSS classes.
- `widgetId`: related model reference.
- `fileStorageModuleFileId`: related model reference.

## Variants

- `default`: renders the related target model for this link.
- `priority-image`: asks the linked public image to load eagerly with high fetch priority. In `content-hero`, the first marked link in display order gets priority.
- `find`: data-fetch wrapper for querying relations.
- `admin-select-input`: admin UI select input for linking relations.
- `admin-table-row`: admin UI row for relation listings.
- `admin-form`: admin UI create/edit form.
- `admin-table`: admin UI table for browsing relations.
