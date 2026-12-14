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

Save an Article with variant `overview-with-private-content-default`. In its
Website Builder Widgets tab, use the normal table for the public introduction.
Add the paid text in **Private text blocks** and select an existing Role.
A Role selected here opens every private text block in this Article. Removing
the last Role closes the section. Each section uses its own `orderIndex`.

The Article fields, ordinary Widgets, embedded public URLs and their descendants
remain public. Upload sensitive media through **Private files**. A file has
its own access list wherever it appears.

In **My publications**, each continuation section is a separate
`content-protected-rich` Website Builder Widget with a `private` placement.
The author can remove a section and undo the change before saving. Saving
removes that placement from the selected article and keeps the Widget
protected, even if this was its last placement. Removing a section leaves
other placements and private files intact.

The Blog repository excludes `private` placements from ordinary queries.
It registers `IProtectedWidgetGuard` with Website Builder so that ordinary
Widget reads also exclude older Widgets linked through a private placement.
The guard supplies a SQL predicate, tracks relation changes and identifies
protected seed records. It never receives a user identity. Keep it until
all such Widgets, including seed records, have a protected variant. Subject
makes the reader-specific decision before loading protected data.
The protected reader passes the placement and Widget together as props.
Do not place private text in a public Widget and then link it here. Previously
published copies and repository history remain accessible to their readers.
