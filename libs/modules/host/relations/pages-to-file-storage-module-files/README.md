# Page → File Storage File

This Host relation attaches files directly to a Page. It stores `pageId`,
`fileStorageModuleFileId`, `variant`, `orderIndex`, `className`, and standard
IDs and timestamps. Deleting a Page or File cascades its links. Deleting a
link preserves both endpoints.

The `cover` variant identifies a Page's social sharing image. The SEO resolver
reads eligible cover placements in order. Other variants remain available for
ordinary file placements. This relation has no public Markdown policy.

Both endpoints expose the links in their Admin v2 Relations tab. The relation
uses the standard CRUD SDK, public collection and count permissions, and exact
record permissions. The dump and seed remap both endpoint IDs on import and
preserve the original relation UUID. Reimporting the snapshot updates the same
placement when the snapshot is newer and preserves newer local edits.
