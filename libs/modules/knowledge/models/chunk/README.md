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

Custom knowledge search embeds the query through Ollama and orders chunks with pgvector cosine distance. The HNSW index is defined in the generated migration so search can use the database vector index.

The `sources-to-chunks` relation connects a chunk to one Source. Global search requires an active chunk, an active link and a visible Source before ranking candidates. Other Sources can keep their own chunks with the same text. Direct reads and counts also hide a chunk if its Source or link is inactive. They allow newly created chunks before the first link exists.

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
