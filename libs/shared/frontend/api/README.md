# Frontend API Library

A library for working with API in SinglePageStartup frontend applications.

## Description

The library provides a set of typed actions for API interaction. All actions are implemented with TypeScript support and follow a unified usage pattern.

## Installation

```bash
npm install @sps/shared/frontend/api
```

## Usage

### Importing Actions

```typescript
import { actions } from "@sps/shared/frontend/api";
```

### Available Actions

- `create` - create a new record
- `delete` - delete a record
- `find` - find records
- `findById` - find a record by ID
- `update` - update a record
- `findOrCreate` - find or create a record
- `bulkCreate` - bulk create records
- `bulkUpdate` - bulk update records

### Data Types

```typescript
import type { ICreateProps, IDeleteProps, IFindProps, IFindByIdProps, IUpdateProps, IFindOrCreateProps, IBulkCreateProps, IBulkUpdateProps } from "@sps/shared/frontend/api";
```

## Usage Examples

### Creating a Record

```typescript
const result = await actions.create({
  model: "user",
  data: {
    name: "John Doe",
    email: "john@example.com",
  },
});
```

### Deleting records

The client and server SDKs use `DELETE <collection>/:uuid` by default.
On a resource configured for cascading deletion, pass `cascade: true` as
an option to select `DELETE <collection>/cascade/:uuid`. This route needs
its own [role permission](../../../modules/rbac/models/permission/README.md#deleted-records).
The API rejects a cascade on an unsupported resource with HTTP 409.

### Finding Records

Use the model SDK when upgrading a reader that expects full rows from a
collection. In a server reader, use `find()` for readable articles.

```typescript
import { api as articleApi } from "@sps/blog/models/article/sdk/server";

const articles = await articleApi.find();
```

For a picker, load just the list. Fetch a single article after the reader
selects an ID, as shown here for the first entry.

```typescript
const summaries = await articleApi.find({ metadataOnly: true });
const firstId = summaries?.[0]?.id;
const article = firstId ? await articleApi.findById({ id: firstId }) : undefined;
```

For registered record collections, the HTTP response changed from
`{ data: [fullRow, ...] }` to a list of discoverable records. For example,
`GET /api/blog/articles` can return this shortened list.

```json
{
  "metadataOnly": true,
  "data": [
    {
      "id": "fc0d23f8-b9e3-4f06-94e3-12ccc1bd9f20",
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z",
      "slug": "example"
    }
  ]
}
```

The list permission allows readers to discover IDs and timestamps. Rows can
also include `slug`, and relations can include `orderIndex`. Permission to
discover an ID does not grant access to the record's contents. Restrict the
collection too if the existence or slug of a record is private.

The current SDK's `find()` reads the details by ID with the same credentials,
preserves list order and skips 401, 403 and 404 responses. A page may contain
fewer readable records than the metadata count suggests. The top-level SDK
option `metadataOnly: true` skips these reads. It is not a URL parameter.

For an external HTTP client, inspect the response flag. When it is true,
read each required record at `GET /api/blog/articles/{id}` with the same
credentials and handle missing or denied records. When the flag is absent,
use the rows returned by the endpoint directly. Do not retry access denials
with an administrator credential.

Upgrade the API and SDK together. Follow the
[record permission migration](../../../modules/rbac/models/permission/README.md#upgrade-an-installation)
for existing data and role assignments. Check custom Startup readers and
external integrations that still read fields such as `data[0].title` directly
from an HTTP collection response.

### Updating a Record

```typescript
const result = await actions.update({
  model: "user",
  id: "123",
  data: {
    name: "John Smith",
  },
});
```

## Notes

- All actions return a Promise
- Strict typing is supported for both input and output data
- Actions automatically handle errors and return typed results

## Public Markdown policy

`@sps/shared-frontend-api` exports `IContentModel`, `IContentRelation` and
`IPageContentResult` for server-rendered guest content. The owning entity
declares the fields and placements it exposes in
`frontend/markdown/src/lib/singlepage/variants.ts`. Every generated
entrypoint also imports `frontend/markdown/src/lib/startup/variants.ts`.
Its default `content` has `variants: {}` and satisfies
`IMarkdownModelOverride` or `IMarkdownRelationOverride`.

`defineMarkdownModel` and `defineMarkdownRelation` apply the Startup
override by key. Set a key to `false` to disable it, or delete the
override key to restore inheritance. Changes to variant files require
no regeneration. `inheritMarkdownVariants` shares a projection across
eligible saved variants. Entities without a public policy use
`nonPublicMarkdownModel` or `nonPublicMarkdownRelation`.

Read through the owning server SDK. The graph uses a bounded guest read
context that omits credentials. Keep client SDKs, React and backend service
imports outside the entity Markdown packages. See the
[Markdown variant contract](../../../../.agents/contracts/engineering/frontend-components.md#public-markdown-variants).
