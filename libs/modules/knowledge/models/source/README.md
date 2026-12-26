# Knowledge Source

Source is the editable knowledge material. One Source can combine several uploaded Files and the user's notes. Chunk is derived from its saved `content`.

The Source API exposes the standard SPS fields, `title`, `content`, optional `description`, `contentHash`, nullable `indexedContentHash`, and nullable `lastIndexedAt`. The backend stores private indexing claims on the Source row.

`contentHash` is computed by the server from content after line-ending and outer-whitespace normalization. A successful atomic index publication sets `indexedContentHash` to that processed hash and records `lastIndexedAt`. Unequal hashes mean the saved text needs indexing. Normal framework updates still change `updatedAt`; it is not used to determine freshness.

The content of a file-backed Source contains a user-context section, descriptions of the attached materials, and a combined overview. The editor edits user context and displays the generated descriptions. Changing attachments through the profile analyzes the current Files again. The server copies user context unchanged into the new content; provider errors retain that context and the attachments. Removing the last File leaves the user's text.

Relations live in the owning modules:

- Knowledge `sources-to-chunks`: derived chunks with one Source owner.
- Knowledge `sources-to-file-storage-module-files`: multiple ordered Files per Source.
- Social `profiles-to-knowledge-module-sources`: profile access to the material.
- Social `messages-to-knowledge-module-sources`: origin or citation.
- Social `skills-to-knowledge-module-sources`: skill input material.

Admin CRUD stores the Source text and computes its hash without calling a model. Profile and chat operations check access through RBAC Subject and commit text and embeddings together. `POST /api/knowledge/sources/:id/reindex` rebuilds vectors from saved content. Direct file-relation CRUD invalidates the derived content of affected Sources.

Ordinary deletion sets `deletedAt` on the Source alone. The Source and its contributions disappear from search. Operators with Chunk access can still read active chunks. The profile operation `deleteSourceWithDerivedData` requests `cascade: true`, which also moves active index links and their chunks to the trash, even if another Source uses them. Restoring the Source restores only that operation's records. An earlier independent deletion stays in effect. Changing an attached File while the Source is hidden can invalidate its index.

A confirmed `destroy` removes the Source and its foreign-key links on this installation. Files and chunks retain their own lifecycle. Reindexing replaces obsolete chunks after checking all remaining links, including hidden ones.

Frontend variants include the normal admin views, `chat-sidebar-item`, and `chat-sidebar-detail`. Data access uses the Source SDK.

## Source updates

Source service owns conditional content and attachment changes, slug upserts,
index publication and aggregate deletion. The Knowledge update and stored File
commands prepare model results before acquiring write locks. They recheck the
Source and its attachment versions inside the transaction that publishes the
text, links and chunks. When preparation fails, the previous text,
attachments and searchable chunks remain available. SVG attachments are
rejected before saving or linking.
