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

The Article operation creates the protected Widget and its private placement
in one transaction. Blog excludes `private` placements from ordinary queries
and dumps. Standard seeds skip private placements. Finding placements with
both an exact Article ID and the private variant returns only `id` and
`orderIndex`. The Subject client requests the placement and its Widget
separately by ID. The API checks the current reader on each detail request.

Before upgrading an older installation, check that every `private` placement
points to a `content-protected-rich` Widget. Reconcile mismatches under the
previous release before starting the new API. Generate fresh public seed
snapshots with the standard dump. Remove both the placement and its Widget
from any older seed set that paired a `private` placement with a public Widget
variant. Previously published copies and repository history remain accessible
to their readers.
