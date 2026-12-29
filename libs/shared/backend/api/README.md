# Repository read dependencies

## REST selection

Shared find, count and ID handlers return records allowed by the operation's
authorization and output schema. They do not infer publication or permissions
from a variant name. Callers select records through ordinary filters. Host Page
owns its public URL and sitemap policy separately from generic CRUD reads.

## Cascade deletion

`CRUDService.delete({ id })` archives one record. With `cascade: true`, the shared
service resolves the services registered in the current app assembly. It follows
only configured relations from the left endpoint to the right. Omit
`repository.cascade` to leave a relation outside the operation. The generator
omits this setting for new relations.

For example, the Blog relation from articles to Website Builder widgets uses
the following repository setting.

```ts
cascade: {
  owner: "articleId",
  child: "websiteBuilderModuleWidgetId",
}
```

Every active placement on a configured relation and its right endpoint move
to the trash, regardless of either variant. The service follows that endpoint's
configured relations recursively. If several paths reach one record, the service
archives it once. It never follows incoming links to other parents.

Enable this operation only where the caller may archive the entire branch.
For example, deleting an article this way archives its widgets and attached
files even if another article uses them. The other article and its placements
keep their own state, but those placements disappear from ordinary reads until
their endpoints are active again. Editing a section only replaces its material
and placements, so the editor can reuse an existing file.

The service validates endpoint order against the table and identifies each
record by table and ID. This allows parent and child to share a table. A cycle,
missing required service or failed child operation rolls back the transaction.
Each record passes through its own service. The root is archived last.

Restore the root using its exact `deletedAt`. The server validates the recorded
branch against the current relationships and restores the root first. It skips
records already deleted before this operation. Permanent removal remains local
and does not invoke this traversal.

For models and relations, `find`, `findById` and `count` check the row's own
`deletedAt` before pagination. A link remains active when either endpoint
moves to the trash. Each linked record and each nested link has its own
deletion state. Permissions still govern access to each resource.

Ordinary CRUD deletion of a chat leaves placements and messages intact.
The Subject operation uses a cascade to archive the chat, messages, threads,
actions, covers and attachments. A Knowledge source can also be archived
with its derived chunks.

The generic REST endpoint requires [its own role permission](../../../modules/rbac/models/permission/README.md#deleted-records).
The author endpoint accepts `cascade=true` within the Subject operation and
checks the author, article and section permissions. Ordinary admin deletion
does not opt in.

## Partial updates

`updateFirstByField` validates a patch against the partial insert schema. Omitted
fields keep their stored values; insert defaults apply only when creating a row.
An explicit empty object or nullable value still replaces that field. Updates
retain field validation and refresh `updatedAt` where the model supports it.
Unchanged relation keys do not need to be resubmitted when changing `variant`.

## Read tracking

`createConsistencyRuntime` collects actual repository reads in an
`AsyncLocalStorage` operation. `find`, `count`, `findByField` and
`findFirstByField` record their candidate scope before reading rows. Empty
results and missing IDs retain a dependency. A literal empty `inArray` has no
changing candidates.

The resource name comes from the effective Drizzle Table. UUID `eq` and
`inArray` filters use the physical column name and the SHA-256 of PostgreSQL's
normalized UUID. A query that supplies every equality in a supported composite
text key can use a single dependency, such as Permission type, method and path.
The installed [database triggers](../../../providers/db/README.md) must capture
that key. Within an AND, one bounding equality scope is sufficient.
Queries without a supported bound use the table's 16 collection generations.
The SQL filter builder currently accepts AND only.
Do not infer support for another SQL predicate from dependency tracking.

A descriptor contains at most 256 keys. Large descriptors collapse to collection
versions observed before that resource's first read. If the bounded descriptor
cannot represent every source, the response receives no consistency capability
and is excluded from the new response cache.

## Joined service reads

Call the effective service for each source. Its `readProjection(alias)` returns
scoped `records` and a `track` method. Register the source filters with
`track` before executing the join, including sources that can return zero
rows. Use a distinct alias per placement. Startup can override the service
method and call `selectProjection` with a predicate to narrow the results.
Keep archived rows behind a dedicated lifecycle operation.

## Custom reads and transactions

Call `trackRepositoryRead(Table, database, filters)` before a custom SQL read.
For a join, call it for each source Table and its candidate scope. Track count,
ordering and top-K candidates, including records outside the returned page.
Custom row locks also register their Table scope. Advisory locks and schema
maintenance queries contain no reusable entity result.

Run `node tools/dev/audit-consistency-reads.mjs` to check custom reads in module
APIs. It reports missing dependencies for Drizzle `FROM` and `JOIN` sources,
including aliases and nested builders. A reader can register its own Table
with `await this.trackRead()`. Register the source of `trackLinkedIds` before
calling it. The helper registers the target. For a shared predicate, each
caller must cover the tables it reads.

The audit follows statically resolved calls and common conditional branches.
Review dynamic SQL, callback dispatch, filters and transaction boundaries
manually. Exercise the resulting cache behavior by changing a dependency
while a second reader is open, including a change to an initially empty list.
Run `npm run test:tools:testing` for the audit command's regression tests.

`withConsistencyDatabase(tx, operation)` passes an operation's transaction to
effective repositories without mutating singleton services. Explicit repository
transaction clones retain their own handle. `withConsistencySnapshot(operation)`
provides a repeatable-read, read-only transaction for service-only aggregates.
Nested HTTP requests have separate SQL snapshots; their dependency descriptors
are merged through the shared `responsePipe` transport observer.

The shared memory cache retains read descriptors. `getAsync` checks authoritative
versions before reusing authorization decisions. For eligible public reads,
Subject can reuse the local decision synchronously as described below.
Both paths propagate dependencies. Each API process reads the journal and
invalidates affected entries. A missing descriptor cannot prove a reusable
authorization result.

## API composition

The API app creates one infrastructure runtime, starts read tracking before
RBAC, and registers response caching after authorization, billing and query
parsing. Business services use ordinary transactions. Knowledge and CRM do not
require publisher setters in the API host or CLI.

[`DefaultApp.useRoutes()`](src/lib/app/default/index.ts) binds each route’s
middleware and handler together with `hono.on(method, path, ...handlers)`.
Declare each operation’s guards in execution order, including guards shared
with another method on the same path. Hono handles HEAD through the GET
chain. Register literal paths before matching parameters such as `:id`.
Mount the controller in a test and exercise both the protected route and
its neighbours, including an allowed request that reaches its handler.

## API response cache

`MIDDLEWARE_HTTP_CACHE=true` enables the single response cache exposed by
`createConsistencyRuntime.cache()`. Read tracking and mutation delivery run
independently of this switch. There is no alternate path/topic response cache.

Measure uncached requests separately from warm hits when changing read
tracking. Alternate the baseline and candidate against the same fixture,
verify equal responses and record hit counts and p95 for each mode.
The [Order total benchmark](https://github.com/singlepagestartup/singlepagestartup/blob/a3066ff09e183cc147545f1128da08b9a8667b32/thoughts/shared/research/singlepage/2026-10-16-automatic-query-dependencies-validation.md#L79-L90)
exceeded its uncached latency budget even though warm hits were faster.
Measure commit-to-WebSocket delivery separately from the browser render.

The API checks RBAC before serving a cached response. The Subject decision
belongs to the current request. Consistency reads its public flag from Hono,
checks for credentials and tracks the database reads behind the decision.
The response key hashes the URL, method, authorization header, cookies,
operator credential, language and requested representation.

For an anonymous GET, Consistency can prefetch a previously registered
public answer. Reuse requires a fresh public decision, a current registration
and matching dependency versions. A missing body, changed dependencies,
expiring reference or stalled dispatcher forces revalidation. Concurrent
validations share a batched PostgreSQL generation lookup. Transactions
keep their own database snapshots. Responses that set cookies or forbid
storage do not enter the cache.

A commit can precede delivery of the corresponding content change.
Each process invalidates entries whose dependency keys changed. An epoch
change discards tracked snapshots. Set `PUBLIC_READ_CACHE_TTL_MS=0` to
require database verification of cached responses on every request.
Changing this setting does not affect the per-request permission check.

The [Host data cache](../../frontend/server/api/README.md#guest-reads-in-nextjs)
uses a separate lifetime and requires working tag delivery. For a tagged
server read of collection metadata, the repository loads the visibility
rules only if a filter, sort or projection needs them. Exact foreign-key
filters still record the matching key when the result is empty. The Host
registers detail reads independently, including denied GETs. Browser lists
that hydrate multiple records under one React Query key retain their broader
permission dependencies. A grant change must also update those lists.
In downstream repositories, await `recordReadScope(route, id)` before using
its SQL condition. This helper now resolves the current request's visibility
rules on first use. Apply the result before sorting, pagination and counts.

| Environment variable         | Default | Scope                                                         |
| ---------------------------- | ------: | ------------------------------------------------------------- |
| `PUBLIC_READ_CACHE_TTL_MS`   |   30000 | Local permission and public response lifetime in milliseconds |
| `PUBLIC_READ_CACHE_MAX_SIZE` |   10000 | Maximum entries in each of the two caches per API process     |
| `KV_ENABLE_AUTO_PIPELINING`  |    true | Group concurrent ioredis commands into fewer socket writes    |

KV operations have a 150 ms request-path deadline. Cache entries expire after
five minutes and respect `HTTP_CACHE_MAX_ENTRY_BYTES` (default 1 MiB).
An unavailable cache falls back to the regular read.

The operator-guarded `GET /api/http-cache/clear` invokes `clearCache()` on the
same runtime. It removes only API response envelopes/pointers. PostgreSQL
generations, journals, OAuth records and subject preferences remain intact.
Next tag invalidation and WebSocket notifications continue when response caching
is disabled.

PostgreSQL capture, dispatcher fencing, retention and migration commands are
documented in [providers-db](../../../providers/db/README.md). The
[transport contract](../../../middlewares/src/lib/revalidation/README.md)
describes private query refs, replay and browser recovery.

## Backend bootstrap

Each module, model and relation declares its Inversify bindings in
`backend/app/api/src/lib/bootstrap.ts`. The shared `createAppBootstrap`
factory creates one container per owner per assembly. Calls to `createService()`
and `bootstrap()` use the default assembly. Both also accept an explicit
`IAppAssembly` from `createAppAssembly()`.

Import `createService` from the entity's bootstrap file to resolve the service
before HTTP starts. Bind `DI.IService` and `DI.IController` in singleton scope
so the controller shares the resolved service and survives an HTTP startup
retry. A failed initialization can rebuild the app using the same container.
Concurrent calls to `bootstrap(assembly)` share startup. The result is
`{ app, service }`, with `service: undefined` for an app-only module.

Give each test its own assembly. Register a freshly constructed replacement
with `overrideService(owner, replacement)`. Use `overrideServiceWith` when
the replacement itself needs to be built in that assembly.

```ts
const specialized = createOrderBootstrap(reservations, paymentIntent);
const assembly = createAppAssembly(({ overrideServiceWith }) => {
  overrideServiceWith(orderBootstrap, (scope) => specialized.createService(scope));
});

const order = orderBootstrap.createService(assembly);
const { app } = await orderBootstrap.bootstrap(assembly);
```

In an owner binding, resolve the assembly from `DI.IAppAssembly`. A service
that extends `CRUDService` can use its protected `appAssembly` in methods
and getters after construction. Direct construction uses the default
assembly.

Each independent assembly needs its own record access provider. For an
RBAC test or a job without HTTP, call [`configureSubjectRecordAccess(assembly)`](../../../modules/rbac/models/subject/backend/app/api/src/lib/bootstrap.ts)
before creating managed records. It returns the Subject service. A test of
a lower module can supply a double with `configureRecordAccess(provider, assembly)`.
Omitting the assembly configures only the default assembly. Child assemblies
inherit their parent's provider until they register one of their own.
Custom readers pass `repository.appAssembly` as the fifth argument to
`withRecordReadScope`. The shared REST handlers already do this.

Use `this.module` for an entity's outgoing relations and child services in
its own module. For example, Order can call
`this.module.product.findById({ id })`. Product has no path back to Order.
An entity with no local children has no `module` getter. Use `this.modules`
for other modules below the consumer in the module order. Subject can call
`this.modules.billing.currency.findById({ id })`. A controller starts from
its service, for example `this.service.modules.crm.form`. Each path resolves
the owning bootstrap in the caller's assembly.

When upgrading a child project, migrate uses of constructor groups such as
`billingModule` and `ecommerceModule`, including test doubles and startup
subclasses with explicit `super(...)` calls. Use the new constructor signature
of the owning service. A public method on the owner's `service/startup` class
appears on each permitted path with its inferred signature. Add the method
once on that class. Use an assembly override when a caller needs a replacement
instance. For order checkout, resolve the Order and use its `paymentIntent` and
`ordersToBillingModulePaymentIntents`. These collaborators handle the reservations
for that order. The Billing module's payment intent handles ordinary billing.

`withRepository(repository, assembly)` copies a service into a transaction
assembly. Register each participating copy as an override so local and foreign
lookups use the repositories from that transaction. Use
`createChildAppAssembly(parent, configure)` to keep all other owner lookups
in the parent assembly.

## Resource descriptions

DatabaseRepository.describe returns serializable table, column and foreign-key
names without querying records. CRUDService.describe and RESTController.describe
forward this contract. `IDefaultApp` defines the shared route-description,
HTTP and data-tooling contract. `DefaultApp` implements it for a resource;
`ModuleApp` implements module composition once, prefixing child descriptions
with the same paths used to mount their Hono routes.

`IModuleApp<Apps>` extends the common contract with the typed child registry.
`createModuleBootstrap` attaches route descriptions to the module owner.
`ModuleApp` starts each child in the module's assembly, runs the protected
`configureApps` hook, mounts routes, and installs the exception filter. It
also delegates dump and seed to children that match the requested type.

The module generator adds each module's public app to the API's `apiModules`
registry. `mountApiModules` mounts these Hono apps under `/api/<name>` and
passes the mounted set to modules that implement `configureRouting`. Host
supplies those route descriptions to Page for URL and metadata masks. Page
loads them on its first routing operation in its own assembly.

Host consumes resource descriptions for URL and metadata masks. API composition
never inspects a controller's service repository or passes Drizzle Table objects
to Host.

HTTP response caching is mounted through HTTPCacheMiddleware. Its runtime option
receives the sole consistency cache capability; it does not create a second
store. ConsistencyMiddleware owns read tracking, diagnostics/check endpoints,
WebSocket lifecycle and delivery startup. RevalidationMiddleware remains the
Next tag and legacy notification adapter.
