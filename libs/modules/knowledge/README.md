# Knowledge

Knowledge stores editable materials as **Source**, derives **Chunk** vectors, and provides scoped retrieval and generation. Several Files can belong to one Source. The user's notes and analyzed file descriptions share its `content`.

The backend lives in `backend/app/api`; Source and Chunk have the standard model layers and SDKs. The facade, indexer and material processor call effective Source, Chunk and relation services. Each model or relation service uses its own repository; File Storage owns byte reads, imports, locks and original deletion. Operation-scoped service instances share one transaction without rebinding singleton repositories. Generic Source and attachment CRUD use the same aggregate commands. Post-commit effects update HTTP cache generations and revalidate the Next fetch tags for affected collections, counts and records before the existing WebSocket event, including CLI/background changes. The API and CLI use the existing revalidation middleware callback and its failure policy. All associations use SPS relations. Social owns profile access, message origin/citations, and skill links. RBAC passes permitted `sourceIds` into Knowledge; Knowledge does not read Social permissions. An explicit empty scope returns no results.

## File analysis

File format is detected from stored bytes. The common material service processes every current attachment:

- PDF: render every page, transcribe text and tables, describe images and diagrams.
- Raster image: recognize text and describe the visual content. SVG and SVGZ attachments are unsupported, including renamed files and existing stored Files.
- Video: sample at one-second intervals by default. For longer clips, increase the interval to cover the duration with at most 120 frames. Combine frame descriptions with time-aligned speech transcription.
- Audio: transcribe speech with segment timestamps.
- UTF-8 text: preserve its structure and timestamps.

The service combines these descriptions with user context into Source content. Files retain their original bytes and are linked through `sources-to-file-storage-module-files`. `/learn` reuses the Message's existing Files and creates one Source for the whole message. Repeating that operation uses the same Source and relations.

Content contains `Контекст пользователя`, `Сведения из материалов`, and `Общее описание` sections. The `knowledge:user` Markdown markers separate confirmed notes from generated file descriptions so reconstruction preserves the notes. AI Chat hides these internal delimiters and the enclosing header in its editor, Preview, and Markdown downloads. The editor changes the notes; Preview includes notes and analyzed materials. Generated descriptions are also available under Analyzed materials. Saving notes preserves the generated sections. A Source without Files can use ordinary text content.

Direct file-relation CRUD invalidates generated content and chunks for every affected Source. When the Knowledge Source update changes text or adds Files, the service prepares the analysis and vectors against the proposed revision before the write transaction. It then locks and rechecks the affected File and Source rows and publishes the text, links and chunks together. Analysis or embedding failures leave the previous text, links and searchable chunks available. Source deletion and public File detachment preserve the stored originals.

Stored File updates and deletions that affect Knowledge go through
`KnowledgeService.updateStoredFile` and `deleteStoredFile`. Knowledge prepares
the replacement indexes, then locks the File and affected Sources and verifies
that the attachment versions still match. The database changes publish together.
File Storage owns deletion of the original bytes and the File record.

## Indexing and search

The server computes SHA-256 `contentHash` from content with normalized line endings and outer whitespace. Saving knowledge to a profile or through chat indexes the proposed content, validates embedding count and dimensions, and commits the Source, its links and its chunks together. An unavailable embedding provider returns HTTP 503 and leaves the previous version intact. Creating or editing a Source through the generic admin CRUD saves its text and content hash without calling an embedding provider. It publishes only if the Source still has the processed hash. Success sets `indexedContentHash` and `lastIndexedAt` through ordinary framework CRUD.

An indexing request records a private claim for the Source, text hash, ordered
attachment versions and embedding configuration. Concurrent requests for that
revision share one computation. An explicit reindex after publication starts
a new calculation.

A missing key, an authorization failure before dispatch or an explicit
provider rejection such as HTTP 401 or 429 marks the attempt as `failed`.
After correcting the configuration or waiting for the rate limit to reset,
run indexing again on the same Source. A worker that had already read the
previous attempt cannot trigger a duplicate retry. OpenAI retries recompute
all batches for the Source, including any earlier successful batches.
A rolled-back publication also permits a new computation, which can incur
another provider charge. If the publication committed and the worker lost
its acknowledgement, ordinary indexing skips the published revision.

A lost connection, HTTP timeout, server error or unreadable success response
leaves the attempt `uncertain`. The provider may have processed the request.
Even `force: true` cannot resend it for the same revision. A different
revision can proceed.

Search accepts only chunks whose Source hashes match. OpenAI vectors carry a provider, model and dimension identity compatible with existing paid Knowledge indexes. The query ranks only matching vectors. Global search excludes personal notes before reading chunk text. `searchAuthorizedSources` takes explicit Source IDs from the owning authorization service and can include personal notes in that scope. When both employee and personal Source IDs are present, it embeds the query once and reserves part of the result for each scope. Neighbor retrieval stays in the same Source version and embedding index.

`Reindex` rebuilds chunks and embeddings from saved content. File analysis is a separate operation. After switching to OpenAI, indexing rebuilds older vectors from the existing Source text even when its content hash still matches. Search reads the current index without rebuilding or publishing any Source. A legacy Source with a missing index can be explicitly reindexed. A bulk index with a limit scans past current Sources to reach outdated ones. `--clear` removes chunks and index markers and preserves Source and its Files/relations. Dry-run makes no writes and invokes no model provider.

## Chat and access

RBAC handles profile-scoped create, read, update, delete, file management, `/learn`, and skill runs. OpenRouter messages can use Knowledge through a natural-language request detected by JEV or an explicit `@knowledge` mention. Search and read/edit tools are bound to Source IDs available to the replying profile.

The shared generation prompt instructs the model to perform one focused
`profile_knowledge_search` when the initial fragments lack facts needed for
the answer, before reporting information unavailable. It requests relevant
`profile_knowledge_read` pages when search excerpts are insufficient or exact
saved wording is needed. Tool failures and missing information are reported
separately.

`profile_knowledge_search` returns bounded excerpts with `sourceId`, `textLength`, and `textTruncated`. `profile_knowledge_read` reads saved content in pages of up to 12,000 Unicode characters and returns `nextOffset` and the current content hash. Both tool responses fit a 24 KiB UTF-8 JSON budget. Pagination preserves the full saved text, including multibyte characters and JSON escapes. Follow `nextOffset` with the same `section`; offsets count UTF-16 code units.

The read response includes a user-context preview. If `userContextTruncated` is true, read all pages with `section=userContext` before editing. `profile_knowledge_edit` directly saves user context and an optional title when the user requests or confirms the edit; it preserves file-derived sections and triggers indexing. The edit must carry the hash returned by the read operation, so a concurrent content change requires another read. Chat edits use the profile-scoped save operation. There is no separate approval entity, version history, or restore operation.

The native `profile_knowledge_files` tool lists exact attachment IDs and the
Source hash. `profile_knowledge_file_detach` is available only for an explicit
current removal request. The scoped Files mutation checks the hash and existing
attachment list atomically, preserves original Files and human notes, and
rebuilds analyzed content and the index. The request completes after the new index is ready. If rebuilding fails, the previous attachment list and index stay available.

Origin and citation links use `messages-to-knowledge-module-sources` with `kind=origin|citation`; skill material uses `skills-to-knowledge-module-sources`. Metadata can contain generation results and usage, but relations determine material ownership and origin.

## API and SDK

- `GET /api/knowledge/status`, `GET /api/knowledge/models`.
- `POST /api/knowledge/search`, `POST /api/knowledge/generate`.
- `POST /api/knowledge/index`.
- `POST /api/knowledge/sources/:id/reindex`.
- `PATCH /api/knowledge/files/:id` with `{ "data": { ...fileFields } }`.
- `DELETE /api/knowledge/files/:id`: delete a stored File and rebuild its Sources.
- Generated CRUD for Source, Chunk, `sources-to-chunks`, and `sources-to-file-storage-module-files`.

New AI Chat message and sidebar uploads allow PNG, JPG, WebP, GIF, PDF, TXT,
MD, CSV and JSON. Frontend pickers and scoped RBAC endpoints reject SVG and
other unsupported uploads. Backend byte, MIME and extension checks reject SVG before upload or association.
Legacy SVG stays stored but cannot enter material analysis, model context or inline
Knowledge previews. Its attachment card reports the unsupported format.

The Knowledge module SDK uses `sourceIds` and `reindexSource`. Source content editing uses its model SDK or the scoped RBAC SDK. The chat sidebar provides Files open/add/replace/detach actions; it saves text changes before changing attachments. Open displays the original stored File in a new browser tab. Analyze files repeats analysis of all current attachments and indexing; Reindex only rebuilds the saved text's index.

## Runtime configuration

PostgreSQL uses `pgvector/pgvector:pg17`. The database bootstrap creates the untrusted `vector` extension as the PostgreSQL administrator before the API role runs migrations. If migrations report `permission denied to create extension "vector"`, follow [Moving an existing installation to the application role](../../../tools/deployer/README.md#moving-an-existing-installation-to-the-application-role).

For system-managed Knowledge, embeddings use `text-embedding-3-large` with 768 dimensions through the OpenAI API. Set `OPEN_AI_API_KEY` in the API environment. In this mode, file analysis and synthesis use GPT‑4.1 and timestamped audio transcription uses Whisper‑1 with the same key. The optional `llm` and `openrouter` embedding modes retain the OpenRouter material analysis path. The standalone Knowledge model catalog and `/knowledge/generate` operation use the `apps/llm` gateway.

When a manager uploads or reanalyzes files in an employee agent’s Knowledge, the API uses that agent’s active provider Identity for embeddings, visual descriptions, speech transcription and the combined summary. The connection must support the configured embedding index and the capabilities each file needs. The default OpenAI connection uses GPT‑4.1 mini for descriptions and summaries and Whisper‑1 for segment timestamps.

| Variable                             | Default                                |
| ------------------------------------ | -------------------------------------- |
| `KNOWLEDGE_EMBEDDING_PROVIDER`       | `openai`                               |
| `KNOWLEDGE_TRANSCRIPTION_MODEL`      | `openai/whisper-1` for OpenRouter mode |
| `KNOWLEDGE_VIDEO_FRAME_STEP_SECONDS` | `1`                                    |
| `KNOWLEDGE_NATIVE_MEDIA_ENABLED`     | `true`                                 |
| `KNOWLEDGE_PDF_INFO_COMMAND`         | `pdfinfo`                              |
| `KNOWLEDGE_PDF_RENDER_COMMAND`       | `pdftoppm`                             |

Install Poppler and FFmpeg for local processing. The application Docker image includes them. Current per-file limits are 100 MB, 200 PDF pages, and 3600 seconds of audio/video. A synthesis input over one million characters is rejected. Empty, failed, or truncated model responses leave the saved version available.

Set `KNOWLEDGE_NATIVE_MEDIA_ENABLED=false` in the API environment and restart the API to disable local PDF, image, audio and video analysis. With the deployer, set it in `tools/deployer/.env` and redeploy the API. UTF-8 text analysis stays available. A Source rebuild clears the previous generated description and index before analyzing its attachments. If native analysis is disabled and a binary attachment needs processing, the original files and user notes remain available for retry. This setting applies to Knowledge media analysis; Telegram voice normalization and RBAC chat audio transcription have their own handlers.

FFmpeg and FFprobe use single-file formats selected from the detected bytes, with the local file protocol as their only input protocol. The service renders images and PDF pages at up to 2048 pixels on the long side and video frames at up to 1280. It runs each utility with a private working directory, a restricted environment and a two-minute timeout. Visual descriptions and speech transcription still send derived media to the configured model provider.

The utilities run under the API's operating-system user. For untrusted uploads, keeping originals and application credentials outside a decoder's reach requires a separate sandbox with no network, read-only access to one input, disposable output and OS-enforced CPU, memory and disk limits. Disabling native analysis removes these utility calls until such isolation is available.

## Verification

Run `@sps/knowledge:jest:test` and `@sps/knowledge:jest:integration` explicitly. Database tests cover scope isolation, stale-result rejection, atomic chunk replacement, file snapshot changes, and File preservation. File processing and chat flows also require native parser fixtures and browser verification.

Conversation compaction belongs to RBAC. Its summaries and unconfirmed working
drafts stay in Social Thread metadata and do not create or edit Sources. RBAC
invalidates derived conversation memory when permitted Source versions change.
Scoped search and complete Source reads still determine current business facts,
even when chat history is compacted or indexing is unfinished. Historical chat
attachments are separate evidence from the Source's current attachment list.

`KnowledgeService.search` accepts an optional `sessionId`. Embedding calls pass
it as `x-session-id`; concurrent searches keep their own session headers. This
field groups provider requests and does not change Source scope or retrieval.
