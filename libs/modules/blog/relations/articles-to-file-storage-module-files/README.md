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
- `inline-image` and `inline-video` display public media at the specified position.
- `inline-download` offers a public file for download regardless of its media type.
- `private` places an existing standalone attachment after the protected content.
- `publication-private` shows media in the Widget that references it.
- `publication-private-download` offers a download inside a Widget.

The last two variants describe the file’s use. The Widget placement sets its
audience. The reader needs permission for the File placement, metadata and
stream. Publishing a public Widget opens its files through the
[File SDK](../../../file-storage/models/file/README.md#reading-file-content-by-id).
Upload separate copies when two Widgets need different audiences.

The following variants support data access and administration.

- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

## Private article attachments

### In the article editor

1. Open Blog → Article in Admin V2. Save the article with the variant
   `overview-with-private-content-default` and open Relations → Files.
2. In **Private files**, choose the access role and select the file.
   **Upload and grant access** creates one protected File, its private placement
   and grants for the placement, File and stream in one transaction. The regular file table below
   still links existing public assets. A private upload leaves any previously
   published copies accessible.
3. Choose another role and grant it access on a file row, or revoke a listed
   role. These changes apply everywhere that File UUID is used. Removing a
   placement alone leaves its grants in place. To stop sharing, revoke access
   before removing the placement. Check for readers with more than one role.

The file policy covers the attachment. Keep confidential text out of public
Article fields. To use the existing subscription flow, link the access role
to the purchased Product in RBAC. Keep `availableOnRegistration` disabled
for a paid role. A Product link on the Article by itself
does not assign a role.

### Through the server SDK

1. Upload with the operator File SDK's `createPrivate` operation and keep the returned File ID. [File Storage upload](../../../file-storage/models/file/README.md#private-content)
2. Save the Article with `overview-with-private-content-default`. Use the Article-to-File relation SDK to create a link with its `articleId`, the returned `fileStorageModuleFileId`, `variant: "private"`, and the desired `orderIndex`. [Article variants](../../models/article/README.md#variants)
3. Grant the readers’ role GET on the placement and File IDs. Add two exact permissions, one for `HEAD` and another for `GET`, on `/api/rbac/subjects/me/file-storage-module/files/{fileId}/content`. Substitute the File UUID. `HEAD` allows the article to display the filename and media type. `GET` allows playback, range requests and downloads.

The reader filters the relation by article ID and loads each placement and file by ID. The generic relation list exposes technical metadata. Reading the endpoints requires GET on the placement ID. Public Markdown omits private placements. The browser uses a same-origin URL that carries the file ID and uses the signed-in session. Removing a role assignment or its exact permission applies to the next request, including a new range request during playback.
