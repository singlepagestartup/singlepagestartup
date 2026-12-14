# Repository read dependencies

## REST selection

Shared find, count and ID handlers return records allowed by the operation's
authorization and output schema. They do not infer publication or permissions
from a variant name. Callers select records through ordinary filters. Host Page
owns its public URL and sitemap policy separately from generic CRUD reads.

## Reading a model with its outgoing relations

`GET <collection>/populate` accepts the same root `filters`, `orderBy`, `offset`
and `limit` as `find`. It requires the verified operator context even when a
guest can read the collection. The response is private and bypasses the shared
HTTP cache. Existing `find` responses and cache keys stay unchanged.

For example, the first slider of a populated Website Builder widget is at
`data[0].widgetsToSliders[0].slider`. A relation can also be the root.
The API groups child IDs per edge and uses the owning services in the same
read snapshot. It preserves relation rows and sorts them by `orderIndex`
when present, then by ID. Repeated placements remain separate. The traversal
omits inaccessible targets and their links, sensitive repositories and links
back to an ancestor. Exceeding `POPULATE_LIMITS` fails the request.

The application registers mounted CRUD services per assembly. Standard
relations need the usual route, repository metadata and foreign keys.
For a self-relation set `populateParentKey` in the relation service. For a
target without a foreign key, override `populateLinks()` and append a
`populateTarget(...)` bound to the owning module's service. Use
`readPopulateRows` to enforce any additional visibility rules in the
service. Tests that only create services can follow the generated service
getters. Bootstrap the modules to include all registered links.

Subject authorizes the article before Blog loads the protected widget branch.
Only trusted service code can select a branch or supply a scoped reader.
This keeps user credentials out of lower modules. A protected placement
does not change the visibility of an independently published slide or file.
File bytes still require a separate transfer through the relevant file route.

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
normalized UUID. Within an AND, one bounding equality scope is sufficient.
Other types, range predicates and unbounded queries use the table's 16
collection generations. The SQL filter builder currently accepts AND only.
Do not infer support for another SQL predicate from dependency tracking.

A descriptor contains at most 256 keys. Large descriptors collapse to collection
versions observed before that resource's first read. If the bounded descriptor
cannot represent every source, the response receives no consistency capability
and is excluded from the new response cache.

## Custom reads and transactions

Call `trackRepositoryRead(Table, database, filters)` before a custom SQL read.
For a join, call it for each source Table and its candidate scope. Track count,
ordering and top-K candidates, including records outside the returned page.
Custom row locks also register their Table scope. Advisory locks and schema
maintenance queries contain no reusable entity result.

Run `node tools/dev/audit-consistency-reads.mjs` to inventory runtime SQL reads
and reject a custom reader without an adapter in its owning function. This
static guard does not prove the scope of an arbitrary SQL join; review the
actual Table sources and predicates.

`withConsistencyDatabase(tx, operation)` passes an operation's transaction to
effective repositories without mutating singleton services. Explicit repository
transaction clones retain their own handle. `withConsistencySnapshot(operation)`
provides a repeatable-read, read-only transaction for service-only aggregates.
Nested HTTP requests have separate SQL snapshots; their dependency descriptors
are merged through the shared `responsePipe` transport observer.

The shared memory cache retains read descriptors. `getAsync` checks authoritative
versions before reusing authorization decisions. Synchronous caches still
propagate dependencies and are invalidated by each API process's journal reader.
A missing descriptor cannot prove a reusable authorization result.

## API composition

The API app creates one infrastructure runtime, starts read tracking before
RBAC, and registers response caching after authorization, billing and query
parsing. Business services use ordinary transactions. Knowledge and CRM do not
require publisher setters in the API host or CLI.

## API response cache

`MIDDLEWARE_HTTP_CACHE=true` enables the single response cache exposed by
`createConsistencyRuntime.cache()`. Read tracking and mutation delivery run
independently of this switch. There is no alternate path/topic response cache.

Authorization runs before cache lookup. Response identity hashes the complete
URL, authorization header, cookies, operator credential, language and requested
representation. Credentials are absent from stored keys and public metadata.
Every hit verifies the envelope's epoch and captured PostgreSQL generations.
Incomplete dependency capture, no-store requests and excluded controller-guarded
routes bypass caching. An excluded route still executes its authorization guards.

KV operations have a 150 ms request-path deadline. Cache entries expire after
five minutes and respect `HTTP_CACHE_MAX_ENTRY_BYTES` (default 1 MiB). A cache
failure becomes a miss; unverifiable generations cannot produce a hit.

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
