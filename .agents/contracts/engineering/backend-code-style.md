# SPS backend implementation

## Ownership of defaults

Keep the implementation of each framework operation, its defaults and
its selection rules in Singlepage. In the framework distribution, Startup
controllers, handlers and services can inherit their base class and connect
dependencies so a project override reaches the original caller. Keep the
constructor or binding limited to that wiring. Put provider choices, command
merging, data access, validation and fallbacks in the base implementation.
Test the public service once with its defaults and once with a replacement.
Keep existing project overrides when regenerating a model or relation.

## Operation names and ownership

- The public record for a model or relation is the effective repository
  `ISelectSchema`. Re-export it from SDK Model as `IModel` or declare
  `export type IModel = ISelectSchema`. Use the same record for the CRUD
  factory on both clients and for the record operations on the server.
  Keep password material, private credentials and internal worker state out
  of the public schema. Leave those fields with the code that owns them.
  Preserve the repository's public Startup fields. A list restricted to
  metadata still needs an authorized detail read to obtain the record.
- When a model or relation has a populated reader, declare
  `export interface IModelPopulate extends IModel` in its SDK Model.
  Spread the complete record at the root and add full related records,
  including the links. Use the related entity's `IModel` at a leaf and
  its `IModelPopulate` for further expansion. Import them with local
  names such as `IModel as ITransaction` and
  `IModelPopulate as ITransactionPopulate`. Keep the original field names,
  values, nullability and project fields. Do not select, omit, substitute
  or repeat the base fields inside a wrapper. Bound recursion at a complete
  row or association and document the stopping point.
- A calculation such as a receipt or a statement has a named service
  operation, an explicit result type and, when exposed, a separate controller
  route and SDK method. Keep the meaning of the stored amount and currency
  intact in CRUD and populate. Test which fields the specialized reader
  actually returns, including when a wallet receives only a fee.

- Expose the standard CRUD factory through one `api` in each SDK. Add
  domain methods to that object in Singlepage. Let Startup override them.
  An admin screen uses the same methods and paths as other callers.
  Configure access through RBAC permissions. Keep business invariants
  such as transaction locks and reference checks in the owning service.
- `find` returns a collection. `findById` reads one record by ID. Preserve
  that distinction in specialized names, such as `findByIdReceipt`.
  Use `findByIdPopulate` for a deeply populated record and `findPopulate`
  for a populated collection when one is needed. Declare the full result
  type in SDK Model before implementing either reader.
- Name a scoped read after the resource path. Start with the owning module
  and model. Append `FindById` after each model selected by ID and `Find`
  for a collection. Include a module name at each change of domain. For
  example, `ecommerceModuleStoreFindByIdOrderFind` lists the orders of one
  store. `ecommerceModuleStoreFindByIdOrderFindById` reads one of those orders.
  `ecommerceModuleStoreFindByIdCrmModuleTaskFind` lists that store's CRM tasks.
  Expose each operation directly on both Subject SDKs. Give each path ID a
  required prop. Keep filters, search and pagination in `params`. A slug
  filter on a collection still returns a collection.
- Export each write schema and its input and result types from the owning
  SDK Model. Import the named schema in the handler and the server SDK.
  A shared mutation helper can infer its types from the supplied operation.
  Keep unrelated schemas out of a shared workspace command object.
- Implement `populate` in the owning services. Follow the declared relations
  down through the services that own the next records. Define the fields,
  leaves, pagination and cycle boundaries explicitly. For a single record,
  use the factory's `findById` on the entity's `/populate` route. Test a
  missing ID, the allowed response, denied access and cache invalidation.
  A permission for the outer operation can reveal every nested field.
  Check the entire response against its audience. When nested records
  have separate audiences, read them through their own authorized SDKs
  or coordinate them in a higher service with the caller's permissions.
  Never infer access to the graph from a grant on the base record.

- Name a function or file for the model or relation and the operation its
  callers perform. Check the name against what it actually selects. For
  example, `selectStoreOfferForProduct` applies to goods and standalone
  services. A filter on an order line's `parentLineId` says which line is
  the main purchase. A store's `primary` variant answers a different question.
- Start at the owning operation. The controller binds the route, its
  middleware and its handler. The service chooses eligible records and
  coordinates writes. The repository implements the query or atomic write.
  Keep a transaction or lock around the full invariant when moving policy
  into a service. Wire dependencies in the owning module's bootstrap;
  `apps/api/app.ts` assembles the modules. For shared literals and helpers
  use the existing home identified by the [code placement contract](code-placement.md).
- Use RBAC Permission records for method-and-route access. Check the actual
  resource owner or service credential at the route that needs it. Before
  adding a global URL rule, trace the mounted middleware and test the route
  with each applicable kind of caller.

## One action, one route, one Permission

Expose each independently grantable user action through RBAC Subject. Give
it a distinct HTTP method and path, its own HTTP Permission, a typed method
in each applicable SDK, and an independently replaceable handler and service
operation. Two actions are independent if a project could allow one and
deny the other, such as reading history and confirming a transfer.

1. Put the acting Subject, the parent that scopes access, and the target
   resource in the path. For example, the route for editing a chat thread is
   `PATCH /api/rbac/subjects/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId`.
   Create a child on its parent's collection. Use literal kebab-case path
   segments for actions. A body can supply values for that action. Never
   select a different action, resource type or HTTP method from a command
   envelope, query parameter or generic action segment.
2. Register each method and path template with its intended role links.
   The global resolver sees the method and path. A template parameter does
   not prove ownership. A Permission without roles is public. Reuse existing
   roles where appropriate and check both the installed grants and the
   standard dump and seed. Never grant a user raw CRUD on a lower module
   to perform a Subject action. Keep administrative CRUD and explicitly
   public reads under their own permissions. MCP uses the caller's authority.
3. Compose small, exported route middleware in order. Verify the signed-in
   Subject against the path, check the required relation to the parent, then
   check the child belongs to that same parent. Use the actual stored links
   and active records. Give each check one purpose. A controller binds the
   route, middleware and handler. Keep business policy in the effective
   services that middleware calls, outside the global permission resolver.
4. Put each policy and operation behind its own effective service or handler
   entrypoint. A project can override one in Startup and inherit changes to
   the others. Never route independent actions through one command switch
   or bundle unrelated access rules in a single class. Share an individual
   policy across its callers. Keep atomic work in one service transaction.
   If access can change before a write or replay, repeat the same policy
   under the relevant locks before committing or returning private results.
5. When replacing a dispatcher, map every old operation and caller to a
   route. Migrate SDKs, UI, consumers and permissions together. Preserve
   narrower project grants and remove the old execution path and grants.
   Verify that a caller allowed one action cannot invoke its sibling, that
   an unrelated child fails even with route access, and that overriding one
   operation in Startup leaves its sibling inherited.

### Follow the existing action structure

Before adding an action, trace a sibling from its registered route to the
effective service. In RBAC Subject, follow the order payment check. Each
action has its own `Handler` and `Service` under the matching Singlepage
paths and a matching Startup subclass for each. The controller supplies
the specific operation through the Subject service. Keep the route, its
middleware and that binding together. A handler validates the HTTP input,
calls its operation and returns the response. Share parsing and calculations
where the contract matches. Avoid a second dispatch layer, grouped Startup
classes and handlers that construct a second service registry. A project
changing one action should edit only that action's override.

### Management by relationship, reading by audience

**Управление по принадлежности, чтение по аудитории.** Classify the
operation by what the caller can do and which facts authorize it. The HTTP
verb alone cannot answer either question.

| User need                                                | Entry point                                             | Decision                                                                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read a published record, placement or public child       | Owning model or relation SDK, direct GET                | Global Permission for that read, including the complete response. Retain the guest cache.                                                         |
| Read a subscriber block                                  | Same direct SDK read with the reader's session          | Exact GET for the placement, widget and each separately protected child. Grant the intended product roles and the author's personal reading role. |
| Edit a publication, product, funnel or stage             | Specific RBAC Subject action                            | Route Permission, authenticated actor, active authority over the parent and the stored link to the requested child.                               |
| Open a private work thread or send a reply               | Scoped Subject action                                   | Check the buyer, participant, current assignment or store relationship for this action. Check the task, chat, thread and message together.        |
| Read a delivered artifact                                | Scoped order operation and authorized file delivery     | Verify the order, recipient, delivered artifact and file. Authorize metadata and bytes, including HEAD, independently.                            |
| Perform operator maintenance or execute a background job | Administrative CRUD or the designated service operation | Verify the operator or service credential and the scope of the operation. Enforce domain constraints on every write path.                         |

#### Public and restricted reads

Keep public reads independent of Subject login. Use the owning SDK's `find`
and `findById` through the normal API. `IsAuthorizedMiddleware` checks the
HTTP Permission for these requests too. Keep login, owner-only middleware
and personal data out of public responses. Do not fetch a mixed graph with
a privileged key, filter it in the browser or replace a cacheable public read
with an authenticated Subject endpoint. A guest page can render its public
portion while a signed-in client requests a protected continuation separately.

A collection grant allows discovery. Review metadata, counts, filters, exact
record URLs, populated responses, files and nested relations separately.
A placement and its target have different IDs. A role-less GET on the article
opens its public fields, so store a placeholder there for restricted text.
Publish a specific record with an exact GET. Attach the selected roles before
exposing a protected record. An absent exact Permission can fall back to a
wider template. Verify effective grants, including archived links and root
access, against both installed data and the seed. Neither `variant` nor a
hidden button authorizes a request.

Use the same cache and Consistency dependencies as other readers. Include
changes to the content, permissions, role assignments and relevant relations
in revalidation. A short propagation delay for cached reads is acceptable.
After revalidation a revoked reader must lose the protected result. A guest
must never receive another session's data. Recheck authority for every write
and replay without relying on a cached page or a previous quote.

#### Management and participation

Use the [Subject action rules](#one-action-one-route-one-permission). A
template grants entry to an operation. Check the actor, active parent
relationship and each child in small, separately overridable policies.
Recheck mutable facts inside the transaction. Never accept a GET grant,
a purchase, a supplied parent ID or a former creator's ID as proof of
authority to edit. Keep explicit administration on its own API. A project
administrator using a store owner's route must satisfy that route's checks.

For an existing article block, confirm the author's profile, the managed
article, the placement and the authority to change its widget. A shared
widget also affects other placements. Reject an in-place edit when the
author cannot control the whole change. A purchased role or personal GET
lets its holder read the block. Changing the audience is a separate
decision. Preserve independently assigned grants on unrelated edits.

A paid service illustrates why a private GET can require a Subject. The
buyer may read the delivered result and write to the order conversation.
Editing the seller's process requires the relationship to the store.
An assigned agent can execute the authorized stage. A message reference
alone cannot authorize a different task or attachment. See the
[worked example](../../../libs/modules/rbac/README.md#paid-service-example).

### Ownership and purchased access

For management, follow the active relationships from the signed-in Subject
to the parent and then to the child. Every `owner` in
`subjects-to-ecommerce-module-stores` can manage that store's accounts,
catalogue, employees, funnels and task discussions. Verify the child belongs
to the same store. Who created the record does not decide access. Removing
the last owner leaves the records intact until someone is assigned again.

Register one HTTP Permission per action. A route template with no role links
passes the global check for any caller. Require a signed-in Subject matching
the path and enforce the ownership checks before returning data or writing.
Adding a store, an owner or a child needs no new role, membership or
record-specific Permission. Never copy a parent's rights to each child.
For a transfer check authority over the source. Receiving a payment requires
no management rights for the sender over the destination.

For a purchased entitlement, such as reading widgets in a subscriber-only
article, verify the assigned role and its Permission links. Use the record's
literal ID when that entitlement covers one record. Verify editing through
the author's relationship to the material. Buying access does not confer
editing rights. Keep administrative CRUD on its own routes.

The backend enforces each request and returns domain data or an error.
The frontend owns which sections and controls it renders for its audience.
Do not add an actions list, visibility flags or an endpoint for choosing
which controls the frontend should draw. See [client state and caching](frontend-components.md#client-state-cache-and-realtime).

See [Subject authorization](../../../libs/modules/rbac/models/subject/README.md#authorization-layering)
and [HTTP Permission matching](../../../libs/modules/rbac/models/permission/README.md#role-less-permissions).

## Service and repository boundaries

Keep a repository responsible for stable reads and writes on its own table.
A Billing Transaction repository can test whether that table contains account
history. The service decides how the answer affects the account. Put eligibility,
cardinality, ownership and the sequence of writes in effective services. Resolve
each dependency through its owning module so a Startup override runs even when
the caller uses Singlepage defaults. Never inject one repository into another.

Use the owning service's public reads first. For joined counts, paging or
visibility, each service can expose a scoped `readProjection`. Compose those
projections in the service that owns the operation. Track each input, preserve
the caller's scope and transaction, and test that a narrower Startup projection
changes the result. A projection must not expose a foreign table or its repository.

RBAC Subject coordinates permission changes through Role, Permission and their
relation services. Follow active assignments to active grants. Never parse a slug
to discover an owner or use a file variant as proof of access. Keep publication
policy in its owning module. Shared code handles generic mechanics only.

Before adding a unique constraint, name the operation that requires exactly one
row and test a second assignment, archival and restoration. A default wallet
can be unique while the account has several wallets. A store can have several
owners and an assistant can serve several stores.

## Entity inheritance

- The owning model or relation exposes its effective Controller and Service from
  `backend/app/api/src/lib/controller/index.ts` and `service/index.ts`.
  Their Startup classes extend the corresponding Singlepage classes. The
  bootstrap imports the public entrypoints and binds the effective classes.
  Additional independently overridden service operations follow the same
  Singlepage and Startup selection at their call site.
- A base controller or service imports its dependencies from their owning
  entrypoints. Its own public entrypoint resolves back through Startup. Put project
  routes, overrides and injections in the owning Startup class. Preserve the
  inherited route bindings and dependency-injection metadata.
- Define the entity's columns and relation foreign keys in
  `backend/repository/database/src/lib/fields/singlepage.ts`. Startup extends
  or overrides the fields in `fields/startup.ts`, and `fields/index.ts`
  exports the effective fields. The existing `schema.ts` builds the sole
  physical Table. The entity's public schema and repository exports use it.
- The owning Client and Server SDK packages export their effective Startup
  implementations. Build the public `api` from the standard CRUD factory for
  that runtime, then add domain methods. Keep named hooks, types and Provider
  available at the same public import. SDK Model exports its effective
  `variants` through `src/lib/variants/index.ts`. Declare saved keys in the
  Singlepage list as literal strings and extend it in `variants/startup.ts`.
  Use literal strings for fixed keys in writes, filters, comparisons and
  fixtures. Never export one constant per key or read a key by array index.
  Markdown publication requires a registered policy.

See the [generator upgrade instructions](../../../tools/plugins/sps-generator-plugin/README.md#upgrading-an-existing-project) for moving
customized flat implementations while keeping the public imports.

## Project data and business rules

- Resolve the active record from the request and its relations. Use a configured
  project default when the caller really needs a default. Verify an explicit
  selection using another store or product. Project UUIDs, example slugs,
  instructions for one product and its expected file format belong in project
  data. For artifacts, use the format selected by the producing operation.
- Trace a configurable rule from its editor through the service that applies
  it. Give the rule one writable source. For example, take an offer's tariff
  from the current offer formula when an Execution starts. Record the charged
  amount on its transaction. Check that the next Execution in an open order
  uses a revised formula and a retry preserves the recorded amount. Keep transport-specific identifiers at the
  adapter boundary when multiple channels share the operation.
- Distinguish shared schema changes from a repair to one installation's
  records. Use the owning admin or SDK and the standard dump for project data.
  A change to the shared seed or migration path needs a downstream use case
  and a check against data from another project.

## Migration baseline

Compare the final change with the PR target branch (normally `main`) and any
confirmed supported deployment. A commit, review build or migration applied
only in the connected development database does not establish a deployed version.

- If a schema, payload or API existed only in an undeployed iteration of this
  branch, remove it directly. Do not ship transfers, backfills, fallback reads,
  compatibility routes, startup checks or tests for that intermediate state.
- Keep migrations already on the target branch. Restore the owning repository's
  migration files and metadata from that baseline before regenerating any
  remaining schema change with `repository-generate`. If the final schema matches
  the baseline, the PR should contain no migrations for that entity. Check for
  pairs of migrations that add and then drop the same fields.
- Resolve any local drift in the [connected development database](repository-context.md#connected-development-database)
  separately. Verify its schema and migration history first and preserve unrelated
  data. Keep local cleanup out of the installation and upgrade paths.
- For a compatibility step, identify the supported version or deployment that
  wrote the data and test the upgrade from that state. Preserve migrations used
  by that deployment even if they predate the merge.

## Domain data and relations

- A pair of business entities has one many-to-many relation. Either endpoint
  can be a model or another relation. Resolve the real endpoints through the
  registered schema before adding a table, including renamed fields, foreign
  keys and the reverse direction. Use the existing relation's `variant` for
  roles such as purchase, refund and work expense. Apply the same rule to a
  model whose behavior depends on its variant.
- Name a reference to a persisted record after its registered model or relation
  across schema fields, service parameters, SDKs and payloads. In CRM, the ID of
  a `tasks-to-stages` row is `tasksToStagesId`. A consumer in RBAC calls the same
  reference `crmModuleTasksToStagesId`. Use the relation's name even when one
  of its variants represents a history event. Trace terms such as `eventId` and
  `receiptId` to their actual target before renaming them. External provider
  identifiers and opaque transport data follow the provider's contract.
- Every relation exposes its own `id`, its two endpoint IDs, `variant`,
  `createdAt`, `updatedAt` and `orderIndex` in the effective table and SDK.
  Use the standard integer `orderIndex` for relation ordering. When an existing
  field already drives that same order, move its readers and writers to
  `orderIndex` and preserve the sequence. Check inherited fields before adding
  columns. Generate schema changes in the owning relation.
- Store exactly two endpoint identifiers on each relation row, one for each
  side named by the relation. Its own primary key identifies the association.
  If a third entity participates, link it to that row by its primary key in a
  separate binary relation. For example, `stores-to-products-to-attributes`
  stores the Store–Product row ID and the Attribute ID. It obtains the Store
  and Product through the first row. Apply this rule to UUIDs, text keys,
  arrays and nested JSON, including references to another row of the same table.
- Relation rows have their own primary key. Repeated endpoint IDs, pairs and
  variants are valid. Enforce a rule such as one settlement per request in the
  owning service, using its transaction and lock when simultaneous requests
  can move money twice. Before proposing database cardinality limits, document
  the explicit operator requirement or evidence of widespread downstream harm
  and why checking the operation in its service is insufficient.
  Keep foreign keys to the actual endpoints.
- Give each independently stored domain model or relation an owning API and SDK.
  Register its effective table and route with Consistency. Follow a returned ID
  through the SDK to a record of that same kind. Mount standard CRUD alongside
  scoped readers and domain commands. Admin V2 uses the owning API and the
  operator's permissions to create, read, update and delete records, including
  historical associations. Enforce authorization and field constraints on the
  server. Preserve the permissions on existing business operations. Verify
  an authorized edit by reading the saved record, and verify denial for a
  caller without write permission. Apply this to independently stored records,
  including those declared inside another entity's schema.
- Keep one writable owner for each fact. Read values through existing relations
  when their IDs determine the answer. A relation stores facts specific to that
  association. Before storing a quantity or amount, show which independently
  chosen fact it represents. A quantity selected on an order line belongs to
  the line. An exchange debit already posted by Billing is read from Billing
  through the transaction endpoint. A DTO may expose that value on a read.
  For an immutable snapshot, specify the event and the historical question it
  answers. Test that changing the source preserves the accepted result.
- Before introducing an association for task history, trace the originating
  event, execution, order and submitted request. Read a value from its owner
  when that path identifies the exact record. Keep a direct link when the
  user chose a specific version, participant or payment that the path cannot
  distinguish. Test a second choice or a later change to the source.
- Billing Transaction stores scalar facts about that transaction. Resolve its
  originating order or line through the owning module's relation. Give the
  operation its own retry key and each fee a receipt-local label. Resolve its
  wallets, denomination, related movements and charges from their binary
  relations in the owning service. The receipt is a read result. When a
  caller needs its debit and credit totals, calculate them from the recorded
  amounts in the service. Check the physical table as well as the response.
- Keep selectable rules and calculations in the owning, overridable service.
  Use the repository for queries, constraints and atomic storage operations.
  Preserve the transaction, lock order and idempotency when moving a rule.
  Keep calculations on the API. SDK methods call the shared transport and
  preserve the operation's input and response contract.
- Resolve task skills through the effective RBAC Execution service. Put a
  project's selection rule in its Startup override. Keep the assignee's Social
  profile as the source of eligible skills and preserve assignment and retry
  checks. See
  [automatic task skill selection](../../../libs/modules/rbac/models/execution/README.md#automatic-task-skill-selection).
- Apply the [module order](module-dependencies.md) to identifiers and payloads.
  Name the entity, module and role where needed to distinguish different IDs.
  Prefer wallet movement to an unexplained term such as `leg`. Use established
  abbreviations only when their meaning is clear in the owning domain.
- Before the first release, target a clean installation with the current schema
  and seed data. Recreate disposable development data when a pilot changes.
  After release, add a backfill only for an identified supported installation
  or released data shape that needs it. Generate schema migrations through
  the owning repository target.

## Control flow

Write backend handlers, services, middleware and their tests so a reviewer can
follow what runs, when it stops and which errors it returns.

- Use a loop that states what remains to process. Iterate collections with
  `for...of`, read streams with `while (!chunk.done)`, and use `do...while`
  when the first attempt must run before the next one can be decided. Never
  write `for (;;)`. For a genuinely unbounded worker use `while (true)` and
  make its cancellation or exit path explicit.
- Give every `if`, `else` and loop body braces. Put each return, throw, break,
  mutation and awaited operation on its own line, including in early exits.
- Reserve ternary expressions for a simple choice between two values. Use
  named intermediate values or explicit branches for nested choices,
  side effects, validation and asynchronous operations.
- Complete asynchronous work before constructing a response. Assign awaited
  service and SDK results to named variables, then pass those values to
  `c.json`, `Response`, MCP response helpers or returned objects. Keep
  conditional work inside its branch, preserve existing `Promise.all`
  concurrency, and keep awaits inside the same error and transaction scopes.
- When reviewing a loop change, check empty input, the last item or chunk,
  early errors and resource cleanup. Preserve the order of side effects.
