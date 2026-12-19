# Page → File Storage File

This Host relation attaches files directly to a Page. It stores `pageId`,
`fileStorageModuleFileId`, `variant`, `orderIndex`, `className`, and standard
IDs and timestamps. Deleting a Page or File cascades its links. Deleting a
link preserves both endpoints.

The `cover` variant identifies a Page's social sharing image. The SEO resolver
reads eligible cover placements in order. Other variants remain available for
ordinary file placements. This relation has no public Markdown policy.

Open **Page → Relations → Files** in Admin V2 to select, upload, replace
or remove a cover. The regular relation table is available from both the
Page and File records. The Page's SEO tab previews the image alongside
the text for each network.

The relation
uses the standard CRUD SDK, public collection and count permissions, and exact
record permissions. The dump and seed remap both endpoint IDs on import and
preserve the original relation UUID. Reimporting the snapshot updates the same
placement when the snapshot is newer and preserves newer local edits.
