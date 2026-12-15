# RBAC Permission Model

## Purpose

Permissions define allowed operations for resources (method/path pairs).

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `type`: permission type (default: `HTTP`).
- `method`: HTTP method.
- `path`: resource path.

## Natural key and startup extension

The database permits exactly one permission for `(type, method, path)`. The
named composite unique index is declared in `constraints/singlepage.ts` and is
retained by the `singlepage -> startup -> index` composition. Startup may add
indexes in `constraints/startup.ts`; replacing this natural key also requires
coordinated service filters, repair behavior, and a generated migration.

Column declarations follow the parallel `fields/singlepage.ts ->
fields/startup.ts -> fields/index.ts` composition. `schema.ts` consumes the
composed fields and constraints; startup-specific overrides stay in their
respective startup files.

## Role-less permissions

A permission without a role allows guest access under RBAC unless the sensitive-route policy applies. A handler can also require ownership, a signature or another resource-specific check. The active policy comes from the permission and role records in the database.

In **Admin v2 → Settings → Public API permissions**, choose a module, select the exact methods and paths to enable and click **Create selected**. The picker reads the project's Permission, RolesToPermissions and PermissionsToBillingModuleCurrencies snapshots on demand. It omits role-bound, paid and sensitive routes, wildcards and grants for a specific UUID. Existing permissions, including ones the project has restricted, appear as already configured. Only selected missing rows are created through the Permission SDK.

Use **RBAC → Permissions** and role assignments to configure other routes. Export the intended records with the standard dump and load them in another installation with the standard seed. Project-specific paths need no entry in TypeScript.

Publication management and the private attachment list use HTTP Permission
templates followed by Subject authentication and ownership or admin checks.
A role-less template lets a request reach those checks. It never grants
access to a particular file or text block.

For a content record, RBAC checks the exact HTTP method and path, including
the UUID. A missing GET permission denies ordinary readers even when a
template matches. A GET permission with no roles publishes the record.
Any one of the linked roles grants access. To close a record to everyone
except its owner, keep the owner's personal role. To close it to all ordinary
readers, remove the permission itself. Removing just the last role publishes
the record.

The storefront quote and address-suggestion endpoints each have a role-less POST
permission under `/api/ecommerce/stores-to-products/:uuid`. Assign a role to
one of these permissions to restrict that operation. Saving a cart selection
uses the buyer’s Subject order route.

## Blog, Website Builder and File Storage reads

The collection permission controls discovery. HTTP `find` returns `id`,
`createdAt`, `updatedAt`, `slug` where present and `orderIndex` for relations.
Exact endpoint UUID filters (`eq` and `inArray`) can locate relation IDs.
This exposes existence and can confirm associations. Keep sensitive names
out of slugs and restrict discovery when even membership is confidential.

The repository limits text searches, other hidden-field filters and sorts
to readable records before counting and paging. The standard frontend SDK
fetches the resulting IDs in bounded groups and omits unavailable records.
Use `metadataOnly: true` to skip those detail requests. A page of IDs can
produce fewer visible items. A metadata count measures discoverable records.

For these collections, `repository.recordRoute` activates permission
maintenance on creation and removal. Author operations also grant the
owner and each selected product role access to individual placements,
child records and links. Review these permissions in **RBAC → Permissions**.
Record UUIDs and personal roles belong to the installation. Keep a database
backup for local grants. A shared seed creates initial grants for new public
rows and preserves local settings on existing records.

### Upgrade an installation

Back up the database and file volumes and pause writes. From `apps/api` run
`bun src/db/record-permissions.ts` to inspect the proposed conversion inside
a rolled-back transaction. Review role-bound templates separately. Run
`bun src/db/record-permissions.ts --apply` before reopening traffic, then
repeat the dry run. The old templates mark collections awaiting conversion.
Keep them out of future seeds so a rerun preserves revoked permissions.
Update API and SDK together. Verify guest metadata, a readable public item,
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
Permissions and RolesToPermissions. Permission supplies route resolution and
its effective `isSensitiveRoute` policy; it does not import incoming role links.
Its constructor takes its repository and PermissionsToBillingModuleCurrencies.

### Social reads without a role

The public site reads widget composition, links crediting profiles on Blog articles,
and the `/api/social/profiles/authors` projection. The author projection returns
the selected image for a publishable author. Chat participants use avatars
supplied by their Subject-scoped chat reads. The raw profile-to-file relation
list, its count and its detail routes require an assigned role.

An empty role list on the raw Chat collection or count grants no access.
Publishing one demo chat requires a GET permission whose path names that exact
Chat UUID. A template does not publish the other chats. Host route enumeration
can discover exact public grants through the Role SDK. Private chat
membership is checked on the Subject routes. Administrators and operator
requests use their existing access paths.
