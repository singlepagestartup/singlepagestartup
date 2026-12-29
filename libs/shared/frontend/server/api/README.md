# Server API Factory

A factory utility for creating API clients in the SinglePageStartup (SPS) project. This library provides a standardized way to create API clients with predefined methods for common CRUD operations.

## Structure

```
src/
└── lib/
    └── factory/
        └── index.ts      # API factory implementation
```

## Implementation

The library exports a single factory function that creates an API client with the following methods:

- `findById`: Retrieve a single record by ID
- `find`: Search for records
- `update`: Update a record
- `create`: Create a new record
- `findOrCreate`: Find or create a record
- `delete`: Delete a record
- `bulkCreate`: Create multiple records
- `bulkUpdate`: Update multiple records

The configured `host` and `route` remain fixed for every operation, including
when a caller supplies untyped serialized props. Method-level `params` and
`options` can override their defaults; they cannot change the API destination.
Each operation forwards only its declared request fields; unknown serialized
properties are ignored. Explicit undefined params/options still clear defaults.

## Guest reads in Next.js

The Node.js Host uses the same server SDK for models and relations.
`find`, `count` and `findById` assign a query tag to each eligible GET.
The tag includes the full request URL, including filters, and the requested
representation. A hydrated `find` has one entry for the list of IDs and
one per detail. Two lists sharing a record can reuse its detail entry.
Within one React server render, readers with the same URL, representation,
tags and lifetime share the pending read. Each receives its own response
body. If the API refuses reuse, waiting readers make independent requests.

Server readers that paginate a hydrated list can pass `onCollectionRead`
to `find`. The SDK reports the original ordered IDs after reading the
details. An inaccessible record still occupies a position in the source
page. Advance the offset or cursor from those IDs and render only the
returned rows. For an empty page or a response without hydration the SDK
calls the callback without IDs. The callback stays in the caller's process.
Startup overrides that delegate to the SDK should forward it.

The Host fetches the original response with `no-store`. It admits the body
to the Next Data Cache only on a registered HTTP 200 carrying both
`X-SPS-Public-Cache: 1` and `X-SPS-Consistency`. The API issues this marker
after a public Subject decision. A collection handler can approve its metadata
or count after applying record visibility and selecting the fields to return.
The File handler can also approve public file metadata after excluding
protected receipts. File bytes and private storage metadata stay outside this
cache. The marker applies only to the SDK's server cache. Keep HTTP cache
restrictions on collections.
Requests with a cookie, Authorization, operator key, unrecognized headers
or an explicit cache bypass, and responses setting a cookie, bypass reuse.
Browser and API-internal SDK calls do not use the Next adapter.

API and Host require the same `HOST_SERVICE_REVALIDATION_SECRET` at startup. Point the
API's `HOST_SERVICE_URL` at the Host that owns the cache. An installation
with independent Host caches needs tag delivery to each cache. SDK callers
outside those servers bypass the Next cache without the secret. Clear old
entries when changing the delivery topology.

The SDK uses the model's `next.revalidate` setting, commonly supplied by
`NEXT_PUBLIC_REVALIDATE` in seconds. Guest queries default to 24 hours.
A shorter explicit interval also shortens the lifetime of a page using
that query. The upper limit is one day. `find({ revalidate: 0 })` bypasses Next for the
list and all its detail reads. The API's Redis cache has its own lifetime.

The guest tag hashes the tuple of URL, `Accept-Language` and `Accept`.
Previous SDKs included an empty operator key in that tuple. Keeping the two
tag sets distinct prevents old collection-wide permission dependencies from
invalidating new per-record entries during an upgrade. Let the old
registrations expire so installations still serving older builds receive
their notifications.

After commit, Consistency matches changed dependency keys against registered
queries. It posts their tags to `/api/revalidate`. The Host expires the
matching entries. The next render reads the affected data again. A guest
403 on a registered resource records the dependencies of the failed lookup
without exposing a query reference or caching the error body. If the record
becomes public, the next render can include it even when the ID list stayed
unchanged. Delivery is asynchronous. During an outage an existing entry may
remain visible until delivery succeeds or the entry refreshes. The same
tags expire the rendered public document. Next may serve the previous
document during background regeneration and retry a failed regeneration.

An open tab keeps its rendered server components until the next render.
Client readers subscribe to their own changes through the existing WebSocket
and React Query integration. For an example, see the Blog article's
[public reader](../../../../modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/blog-module/article/private-content-default/server.tsx)
and [client continuation](../../../../modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/blog-module/article/private-content-default/client.tsx).

## Usage

```typescript
import { factory } from "@sps/shared/frontend/server/api";

// Create an API client
const api = factory<YourType>({
  route: "/api/your-endpoint",
  host: "https://api.example.com",
  params: {
    // Optional default params
  },
  options: {
    // Optional default options
  },
});

// Use the API client
const result = await api.findById({ id: "123" });
const items = await api.find();
const created = await api.create({
  data: {/* ... */},
});
```

## Type Safety

The factory is fully typed with TypeScript and supports:

- Generic type parameter for response data
- Type-safe parameters for each method
- Proper typing for options and parameters

## License

MIT
