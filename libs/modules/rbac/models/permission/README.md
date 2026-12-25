# RBAC Permission Model

## Purpose

Permissions define allowed operations for resources (method/path pairs).

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `deletedAt`: UTC time of removal, or `null` for an active permission.
- `variant`: display variant.
- `type`: permission type (default: `HTTP`).
- `method`: HTTP method.
- `path`: resource path.

## Natural key and startup extension

The database permits at most one active permission for `(type, method, path)`. The
named composite unique index is declared in `constraints/singlepage.ts` and is
retained by the `singlepage -> startup -> index` composition. Startup may add
indexes in `constraints/startup.ts`; replacing this natural key also requires
coordinated service filters, repair behavior, and a generated migration.

Column declarations follow the parallel `fields/singlepage.ts ->
fields/startup.ts -> fields/index.ts` composition. `schema.ts` consumes the
composed fields and constraints; startup-specific overrides stay in their
respective startup files.

## Role-less permissions

The middleware uses one resolver for ordinary CRUD and additional operations.
The [deleted record operations](#deleted-records) require separate grants.
The resolver checks the exact HTTP method and path, then bracket templates,
UUID masks and the method's `*` path. A concrete permission takes precedence
over a wider grant. A matching permission with no roles is public, including
a write permission. If roles are linked, the caller needs one of them.
A role linked to `HTTP * *` grants access independently of its name.
An ending `[id]` or `[entity.id]` matches a UUID, so a detail grant does
not cover a sibling named `count`. A `:uuid` segment always requires a UUID.
Avoid overlapping bracket templates. The resolver uses the first match
in ascending Permission ID order.

Only [the listed authentication endpoints, favicon and Page SEO](../../../../middlewares/src/lib/is-authorized/routes/singlepage.ts)
skip global authorization. The authorization endpoint itself must stay exempt
to prevent recursion. Configure all other application routes in `rbac.permissions`.
The middleware checks access before the controller validates the session,
signature, membership or ownership. A route denial returns 403 even if its
controller would have returned 404. Cache and observer exclusions never grant access.

The framework snapshot includes separate GET and HEAD permissions for
`/public/[...name]`. The final `[...name]` matches one or more path segments.
File Storage still decides whether the requested asset is public. Review
`POST /api/consistency/check` and `GET /ws/revalidation` when configuring
live updates. The browser needs both for subscriptions and recovery.

In **Admin v2 → Settings → Public API permissions**, choose a module, select the exact methods and paths to enable and click **Create selected**. The picker reads the project's Permission, RolesToPermissions and PermissionsToBillingModuleCurrencies snapshots on demand. It suggests public `/api/` paths and omits grants linked to roles or billing in either the snapshots or the installed database. It skips `*` and concrete UUIDs. Existing public rows appear as configured. Only selected missing rows are created through the Permission SDK.

Use **RBAC → Permissions** and role assignments to configure other routes. Export the intended records with the standard dump and load them in another installation with the standard seed. Project-specific paths need no entry in TypeScript.

Publication management and administrator file settings use HTTP Permission
templates followed by Subject authentication and ownership or admin checks.
A role-less template lets a request reach those checks. It never grants
access to a particular file or text block.

For a grant on one record, use its exact UUID. For example, publishing
`GET /api/rbac/roles/<uuid>` does not publish the Role list or count.
A broad template can make other records readable, including records
without a specific permission. Check matching templates and wildcards
before relying on the absence of an exact grant. To close a record to
everyone except its owner, keep the owner's personal role. A soft-deleted assignment still keeps
the permission private. To publish, explicitly set a public audience in
the owning service or create a new role-less grant after revocation. The
[current session](../subject/README.md#reading-the-current-subject)
is available through `authentication/me`.

The storefront quote and address-suggestion endpoints each have a role-less POST
permission under `/api/ecommerce/stores-to-products/:uuid`. Assign a role to
one of these permissions to restrict that operation. Saving a cart selection
uses the buyer’s Subject order route.

A storefront quote reads the offer's pricing links with the caller's permissions.
For each link the buyer should see, grant
`GET /api/ecommerce/stores-to-products-to-attributes/<link-id>` to the same
audience. Use the link's ID in the target database. A public grant also lets
guests read that link directly. Check that the quote lists the expected
currency, then request the amount in that currency.

## Record reads in all modules

The collection permission controls discovery. HTTP `find` returns `id`,
`createdAt`, `updatedAt`, `slug` where present and `orderIndex` for relations.
Exact endpoint UUID filters (`eq` and `inArray`) can locate relation IDs.
This exposes existence and can confirm associations. Keep sensitive names
out of slugs and restrict discovery when even membership is confidential.

The repository limits text searches, other hidden-field filters and sorts
to readable records before counting and paging. It checks each row's exact
GET permission first and consults the collection's matching template or
method wildcard only when no exact grant exists. A caller with the HTTP
root role can read the entire collection. The standard frontend SDK
fetches the resulting IDs in bounded groups and omits unavailable records.
Use `metadataOnly: true` to skip those detail requests. A page of IDs can
produce fewer visible items. A metadata count measures discoverable records.

The collection, its `/count` and each detail URL are separate requests.
Subject checks access before Consistency can return a cached response.
A server key is trusted only after verification. A claimed role, Subject ID
or SDK option cannot set the operator flag.

Set `repository.recordRoute` to the SDK route to issue an initial GET grant
on insert, including inserts outside the admin panel. An ordinary insert
without this configuration creates no exact grant. Wider permissions
can still apply.

Both admin forms send `publicRead=true` or `publicRead=false` on a collection POST.
The middleware requires a signed-in Subject whose role grants `HTTP * *`, or
an operator credential, before applying the choice to that collection. A checked box requests a grant even for an
opt-in resource. Clearing it suppresses the initial grant. Protected text,
private placements and private files keep their publication rules.
Editing a record leaves
its grants alone. To change the audience, edit the exact GET grant in
**RBAC → Permissions**.

The insert and its initial grant share a transaction. Repeating the grant
preserves the existing permission and any role assignments. A soft deletion
keeps those assignments for restoration. Physical deletion removes all HTTP
permissions for the record's exact path and its subroutes, including
`/restore` and `/destroy`. The same rule applies to each row removed by a
foreign key cascade. Other records and route templates keep their permissions.

The mounted Subject controller checks current session state, permissions
and role assignments for every protected HTTP request. Consistency tracks
the dependencies of the response, including the authorization reads.
An earlier public response can never grant access by itself.

On the Host, [guest server reads](../../../../shared/frontend/server/api/README.md#guest-reads-in-nextjs)
can reuse a registered public result without reaching the API. A change to
the exact permission or its role links expires that query through Consistency.
Delivery is asynchronous. To verify the transition, load a page with a
closed child, grant the child a public GET, assign a role, then soft-delete the
assignment and explicitly publish the child again. Reload the same guest URL after each delivery. The child should
be absent, visible, absent, absent and visible in that order. Check the restricted
view with a second session that holds the role.

Author operations also grant the
owner and each selected product role access to individual placements,
child records and links. Review these permissions in **RBAC → Permissions**.
Product subscriptions use the role ID. Renaming a role leaves membership intact.

## Transferring permissions

The full dump includes every row of each enabled entity. The snapshot
records how many role and currency links belong to each permission,
including hidden links. Seed resolves UUIDs in HTTP paths, generated
role slugs, role titles and product links before matching records on the
target installation. The existing ID map takes precedence. An owner
outside the snapshot, such as a Subject, must already have a confirmed
local ID. Seed never enables an excluded entity to fill a missing link.

The importer checks role assignments and billing requirements in the
same transaction as the permissions. A missing participant, changed
audience or missing restriction aborts the import. Reconcile the mapping
and the transfer configuration before retrying. The full import creates
no default public grants.

Load ordinary models, including RBAC Widgets, before the relations that
reference them. Resolve HTTP permission paths after those relations have
their local IDs. Import role and currency assignments last. Verify a fresh
import with a Host placement for an RBAC Widget and a permission on one
of its links.

Destroy removes the record's exact HTTP grants and subordinate paths.
It can retire an empty generated role after its owner disappears. If the
role still restricts another record or has other assignments, the whole
operation rolls back. Reassign that access explicitly and check the same
users retain it before retrying. Removing the last role from an otherwise
active permission could make it public.

The RBAC app registers the Role repository’s assignment checks when it
starts. If an isolated transfer runs without these checks, it stops with
a configuration error. Use the standard API dump and seed commands to
include the registered checks.

The public starter snapshot omits deleted rows, installation-specific
roles, exact UUID paths and permissions for deleted records. It also
omits permissions whose restrictions cannot travel with them. Use the
protected snapshot for transfers between installations.

## Deleted records

Configure each model and relation separately. For a collection such as
`/api/blog/categories`, assign the following HTTP permissions to the roles
that need them.

| Permission                                  | What it allows                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `DELETE /api/blog/categories/:uuid`         | Mark an active category as deleted.                                                             |
| `GET /api/blog/categories/deleted`          | Inspect deleted categories with `?deleted=only` on the collection, `/count` or a category UUID. |
| `POST /api/blog/categories/:uuid/restore`   | Restore a deleted category if the current dependencies, permissions and unique keys allow it.   |
| `DELETE /api/blog/categories/:uuid/destroy` | Permanently remove a deleted category on this installation after explicit confirmation.         |

`GET /api/blog/categories/deleted` is a permission key. To list deleted
categories, request `GET /api/blog/categories?deleted=only`. Use the same
parameter when fetching each result by ID. The API checks the operator's
grant and the resource's access restrictions before returning metadata,
counts or content. Ordinary GET and DELETE grants confer none of these
additional rights. These operations require an active role assignment to
the exact grant, the matching action mask or the root `HTTP * *` permission.
A verified operator secret also qualifies. Role-less permissions and
ordinary method wildcards cannot authorize these operations. The
middleware checks the permission before public cache lookup and sends
`Cache-Control: private, no-store`.

Send `deleted=only` once, at the top level. Other values, repeated or nested
parameters and unsupported routes return 400. The option applies only to
the requested collection. Ordinary reads hide deleted rows and links to
deleted endpoints. An authorized ordinary read of a deleted UUID returns 404.

Restore and destroy require the deletion timestamp the operator inspected.
A changed version returns 409. Restoring a record preserves any independent
revocation or deletion of its links. A deleted role or membership cannot
grant access or make restricted data public. A subsequent seed can transfer
a deletion or restoration for an enabled entity. Destroy applies locally.
To erase a copy on another installation, confirm the operation there.

Destroying the last role assignment would make the permission public.
Give another role the permission first, or revoke and destroy the
permission itself. The same check applies when destroying a role would
cascade to its assignments. Restoring a Subject invalidates old tokens.
The fulfillment service must reassign a revoked product role.

## Upgrade an installation

Back up the database and file volumes and pause writes. Audit role-less
permissions, including templates and wildcard paths, before opening traffic.
Check writes to ownership links as well as reads. Remove unintended grants
or bind them to roles. An exact DELETE on a single record is narrower than
a DELETE template that can remove any link by ID.

For existing Blog publications, run the [private placement check](../../../../../tools/runtime/README.md#framework-presentation-and-order-maintenance)
before starting the updated API. Follow the
[deployment upgrade checks](../../../../../tools/deployer/README.md#upgrade-an-existing-deployment)
for the full schema upgrade. The permission migration target
`npx nx run @sps/rbac:models:permission:repository-migrate` installs
deletion triggers for the effective SDK routes in the Consistency catalog.
The registration trigger covers resources added later. This affects future
DELETE operations. Review earlier orphaned grants separately. TRUNCATE
does not run row deletion triggers.

Keep the old GET templates in the database until conversion. The script
uses them to identify which records need grants. A collection GET alone
cannot restore the intended audience of each existing Article.

From `apps/api` run
`bun src/db/record-permissions.ts` to inspect the proposed conversion inside
a rolled-back transaction. Multiple matching templates or a role-bound
template on an automatically published resource require review. Resolve
the intended audience before continuing. Removing a role just to complete
the conversion can expose private content. Run
`bun src/db/record-permissions.ts --apply` before reopening traffic, then
repeat the dry run. The conversion replaces GET templates, preserves
their role assignments, initializes Host collection permissions and fills
public relation collections that had no detail grants. Only templates for
registered collections trigger this conversion. Keep them out of future
seeds so a rerun preserves revoked permissions. Projects can override
the conversion in the [Subject Startup service](../subject/backend/app/api/src/lib/service/startup/record-permissions-migration.ts).

New customer-work uploads receive exact GET and HEAD grants for the owner's
personal Subject content route. Ordinary Chats grant readable records and
files according to membership and invitation history. Employee training,
placed-order support and customer-work Chats grant each verified participant
an exact Subject-scoped GET for the threads route, with the current business
scope checked on every read. Existing records without a required grant stay
unavailable until an operator issues the intended permission.

Update the API, Host and both SDKs together. Check Startup overrides and
[external clients that consume collection responses](../../../../shared/frontend/api/README.md#finding-records).
Verify guest metadata, a readable public item,
a denied item and revocation on a nested record. For rollback, restore the
matching database backup and application versions before allowing requests.

## Variants

- `default`: placeholder permission view.
- `find`: data-fetch wrapper for querying permissions.
- `admin-form`: admin create/edit form for permission fields.
- `admin-select-input`: admin select input for choosing a permission.
- `admin-table`: admin table listing permissions.
- `admin-table-row`: admin row showing permission fields.

## Public resource discovery

[Role](../role/README.md#exact-public-resource-discovery) owns discovery across
Permissions and RolesToPermissions. Permission supplies route resolution.
Its constructor takes its repository and PermissionsToBillingModuleCurrencies.

### Social reads without a role

The public site reads widget composition, links crediting profiles on Blog articles,
and the `/api/social/profiles/authors` projection. The author projection returns
the selected image for a publishable author. Chat participants use avatars
supplied by their Subject-scoped chat reads. An exact GET permission without
roles on the profile-to-file relation or Chat collection publishes the list
metadata. A separate permission controls the count.

To publish one relation or demo Chat, grant GET on that exact UUID.
A broader permission can grant direct access to other matching paths.
Host route enumeration discovers exact public grants through the Role SDK.
Subject routes check private chat membership. Administrators and operator
requests use their existing access paths.
