# Blog Articles to File Storage Module Files Relation

## Purpose

Links articles to uploaded files (images/documents) for media attachments.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `articleId`: linked article ID.
- `fileStorageModuleFileId`: linked file ID.

## Variants

- `default`: renders the related file using its frontend variant.
- `private`: places a file in the article's authenticated content slot.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

## Private article attachments

1. Upload with the operator File SDK's `createPrivate` operation and keep the returned File ID. [File Storage upload](../../../file-storage/models/file/README.md#private-content)
2. Save the Article with `overview-with-private-content-default`. Use the Article-to-File relation SDK to create a link with its `articleId`, the returned `fileStorageModuleFileId`, `variant: "private"`, and the desired `orderIndex`. [Article variants](../../models/article/README.md#variants)
3. Give the readers' role two exact HTTP permissions, one for `HEAD` and another for `GET`, on `/api/rbac/subjects/me/file-storage-module/files/{fileId}/content`. Substitute the File UUID. `HEAD` allows the article to display the filename and media type. `GET` allows playback, range requests and downloads.

The article shows each file after its own access check. The browser uses a same-origin URL that carries the file ID and uses the signed-in session. Public Markdown omits private placements. Removing a role assignment or its exact permission applies to the next request, including a new range request during playback.
