# Blog Articles to Website Builder Module Widgets Relation

## Purpose

Links articles to website-builder widgets for embedding content blocks within articles.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `articleId`: linked article ID.
- `websiteBuilderModuleWidgetId`: linked website-builder widget ID.

## Variants

- `default`: renders the related website-builder widget using its frontend variant.
- `private`: a saved link to a protected Widget, rendered from authorized Subject data.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

## Mixed articles

In **My publications**, the introduction stays public. Each continuation
uses an ordered `private` placement with a Website Builder Widget. The author
can remove a section and undo the change before saving. Saving removes that
placement and its grants. Other sections and attachments stay in place.

The reader filters the relation by `articleId`. HTTP `find` returns technical
metadata including `id` and `orderIndex`. GET by placement ID provides the
Widget ID. The reader then loads the Widget and each child through its own
SDK. Every step checks an exact [Permission](../../../rbac/models/permission/README.md#blog-website-builder-and-file-storage-reads).
A payment grants the role associated with the selected product. Each
selected role can open the section through its own grants.
