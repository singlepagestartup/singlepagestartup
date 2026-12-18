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

Admin CRUD stores the Source text and computes its hash without calling a model. Profile and chat operations check access through RBAC Subject and commit text and embeddings together. `POST /api/knowledge/sources/:id/reindex` rebuilds vectors from saved content. Direct file-relation CRUD invalidates the derived content of affected Sources. Deleting a Source removes its chunks and relations and preserves Files.

Frontend variants include the normal admin views, `chat-sidebar-item`, and `chat-sidebar-detail`. Data access uses the Source SDK. The AI Chat editor prototype lives in `apps/studio/modules/knowledge/models/source/singlepage/ai-chat-editor`.

## AI Chat record and form variants

`id-ai-chat` receives a Source reference with an ID. Its SPS record wrapper
loads the current Source through the matching client or server SDK before
rendering the editor. The renderer uses `IComponentPropsExtended`; caller save,
discussion and attachment callbacks retain the RBAC scope that created them.
RBAC supplies the record wrapper's query function from the profile-scoped
Knowledge reader. It does not grant global Knowledge Source reads to render
the owner's document. The wrapper retains normal realtime invalidation.

`form-ai-chat` creates a section before a Source exists. It uses the shared form
wrapper, accepts an initial title and content, and makes no `findById` request
without an ID. The document's RBAC composition creates and links the Source.
The editable fields live in its `ClientComponent`; the saved-record variant
reuses those fields after loading its record.

Source service owns conditional content and attachment changes, slug upserts,
index publication and aggregate deletion. The Knowledge update and stored File
commands prepare model results before acquiring write locks. They recheck the
Source and its attachment versions inside the transaction that publishes the
text, links and chunks. When preparation fails, the previous text,
attachments and searchable chunks remain available. SVG attachments are
rejected before saving or linking.
