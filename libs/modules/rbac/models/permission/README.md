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

A role-less exact HTTP permission publishes the corresponding ordinary CRUD
operation. For example, `GET /api/rbac/roles/<uuid>` publishes the public
fields of one Role. Listing and counting Roles require separate permissions.
Role-less write templates remain closed on ordinary CRUD routes. Assigned
roles can authorize write templates. Specialized endpoints retain their
own authorization policy and may require ownership, a signature or a service
credential.

In **Admin v2 → Settings → Public API permissions**, choose a module, select the exact methods and paths to enable and click **Create selected**. The picker reads the project's Permission, RolesToPermissions and PermissionsToBillingModuleCurrencies snapshots on demand. It omits role-bound, paid and sensitive routes, wildcards and grants for a specific UUID. Existing permissions, including ones the project has restricted, appear as already configured. Only selected missing rows are created through the Permission SDK.

Use **RBAC → Permissions** and role assignments to configure other routes. Export the intended records with the standard dump and load them in another installation with the standard seed. Project-specific paths need no entry in TypeScript.

Publication management and administrator file settings use HTTP Permission
templates followed by Subject authentication and ownership or admin checks.
A role-less template lets a request reach those checks. It never grants
access to a particular file or text block.

For registered record reads, Subject checks the HTTP method and path, including
the UUID. A missing GET permission denies ordinary readers even when a
template matches. A caller with a role linked to `HTTP * *` can execute
all registered CRUD operations. A valid session can also read its own
[Subject](../subject/README.md#reading-the-current-subject).
Any one of the linked roles grants access. To close a record to everyone
except its owner, keep the owner's personal role. To close it to all ordinary
readers, remove the permission itself. Removing just the last role publishes
the record.

The storefront quote and address-suggestion endpoints each have a role-less POST
permission under `/api/ecommerce/stores-to-products/:uuid`. Assign a role to
one of these permissions to restrict that operation. Saving a cart selection
uses the buyer’s Subject order route.

## Record reads in all modules

The collection permission controls discovery. HTTP `find` returns `id`,
`createdAt`, `updatedAt`, `slug` where present and `orderIndex` for relations.
Exact endpoint UUID filters (`eq` and `inArray`) can locate relation IDs.
This exposes existence and can confirm associations. Keep sensitive names
out of slugs and restrict discovery when even membership is confidential.

The repository limits text searches, other hidden-field filters and sorts
to readable records before counting and paging. It checks each row's exact
GET permission and the caller's roles, including the HTTP wildcard.
The standard frontend SDK
fetches the resulting IDs in bounded groups and omits unavailable records.
Use `metadataOnly: true` to skip those detail requests. A page of IDs can
produce fewer visible items. A metadata count measures discoverable records.

All registered CRUD collections and individual records use the same permission resolver. A role-less exact GET grant makes the corresponding collection metadata or record available to a guest. Permissions on `/count` are independent of permissions on `find`. Specialized projections, such as a Billing transaction receipt or redacted provider identity relationships, retain their own read policies.

Each module registers the CRUD routes it mounts. The API checks the exact
permission before reusing a public response. A role-bound response, an
operator response and a record collection use `private, no-store`. The
request-scoped operator flag records successful server key verification.
It cannot be set by passing a role, subject ID or client option.

Set `repository.recordRoute` to the SDK route to issue an initial GET grant
on insert, including inserts outside the admin panel. An ordinary insert
without this configuration leaves the record closed to ordinary readers.

Both admin forms send `publicRead=true` or `publicRead=false` on a collection POST.
The middleware requires a signed-in Subject whose role grants `HTTP * *`, or
an operator credential, before applying the choice to that collection. A checked box requests a grant even for an
opt-in resource. Clearing it suppresses the initial grant. Protected text,
private placements and private files keep their publication rules.
Editing a record leaves
its grants alone. To change the audience, edit the exact GET grant in
**RBAC → Permissions**.

The insert and its initial grant share a transaction. Repeating the grant
preserves the existing permission and any role assignments. DELETE removes
the exact HTTP GET and HEAD grants for the deleted UUID, including those
of rows deleted through a foreign key cascade. It succeeds if a grant is
already absent. Other methods, routes and templates keep their permissions.

For registered resources the API calls the mounted Subject authorization
controller before using a cached response. On a credential-free GET for the
same record, Subject can reuse a public permission lookup while the consistency
runtime holds a current response. If the runtime revision changes, Subject
checks the Permission and RolesToPermissions versions in PostgreSQL before
reusing the lookup. Lists and nested reads also check these versions.
Role-bound checks read current membership and grants.

On the Host, [guest server reads](../../../../shared/frontend/server/api/README.md#guest-reads-in-nextjs)
can reuse a registered public result without reaching the API. A change to
the exact permission or its role links expires that query through Consistency.
Delivery is asynchronous. To verify the transition, load a page with a
closed child, grant the child a public GET, assign a role, then remove the
assignment. Reload the same guest URL after each delivery. The child should
be absent, visible, absent and visible in that order. Check the restricted
view with a second session that holds the role.

Author operations also grant the
owner and each selected product role access to individual placements,
child records and links. Review these permissions in **RBAC → Permissions**.
Seed allocates new record IDs. A UUID embedded in an HTTP path cannot be
remapped as a foreign key. The dump omits HTTP permissions with a full UUID
path segment and their role and currency links. It excludes personal roles
and generated roles whose slugs refer to a local Subject, Profile, Order or
Chat. If a transferable permission would lose its last role, the dump stops.
Review its audience, assign a portable role when appropriate and rerun the
complete dump. Discard partial snapshots from a failed run. Each exported
role-to-product link requires an existing product.
Product subscriptions use the role ID. Renaming a role does not change
membership. Keep a database backup for local grants. A shared seed creates
initial grants for new public rows and preserves local settings on existing
records.

### Upgrade an installation

Back up the database and file volumes and pause writes. For existing Blog
publications, run the [private placement check](../../../../../tools/runtime/README.md#framework-presentation-and-order-maintenance)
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
metadata. A separate permission controls the count. Publishing one relation
requires an explicit GET permission for its UUID.

Publishing one demo chat requires a GET permission whose path names that exact
Chat UUID. A template does not publish the other chats. Host route enumeration
can discover exact public grants through the Role SDK. Private chat
membership is checked on the Subject routes. Administrators and operator
requests use their existing access paths.
