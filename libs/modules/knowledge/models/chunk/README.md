# Knowledge Chunk Model

## Purpose

Chunks are searchable fragments derived from source content. Each chunk stores text, parser metadata, and a 768-dimensional embedding for pgvector cosine search.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `deletedAt` records when this chunk was hidden.
- `variant`: display variant.
- `text`: chunk text sent to search and generation context.
- `embedding` stores 768 values from the configured embedding model. The default is OpenAI `text-embedding-3-large`.
- `chunkIndex`: stable position within the source.
- `tokenEstimate`: approximate token count used to bound generation context.
- `contentHash`: hash of the chunk text.
- `metadata`: JSON metadata, including path, timestamp, heading, or parser details.

## Search Behavior

Knowledge search embeds the query with the configured provider and orders chunks by pgvector cosine distance. The generated migration defines an HNSW index.

The `sources-to-chunks` relation connects a chunk to one Source. Different Sources may index the same text in separate chunks. Global search ranks only active chunks linked to an active Source whose index matches the saved content. It excludes customer memory. Scoped searches use the caller's permitted Source IDs.

Direct Chunk reads and counts use the chunk's own `deletedAt`. An operator with Chunk access can read an active chunk after its Source or link was deleted. An explicit Source cascade moves the linked chunks into the trash too.

## Variants

- `default`: placeholder chunk view.
- `find`: data-fetch wrapper for querying chunks.
- `find-by-id`: fetch a chunk by ID on server or client.
- `admin-form`: admin create/edit form for chunk fields.
- `admin-select-input`: admin select input for choosing a chunk.
- `admin-table`: admin table listing chunks.
- `admin-table-row`: admin row showing chunk fields.

## Related API

Use `/api/knowledge/search` for vector retrieval and `/api/knowledge/generate` for grounded answers. Generated CRUD routes remain available through the chunk model SDK.
