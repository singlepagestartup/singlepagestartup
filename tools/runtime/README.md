# Runtime maintenance

Direct `npm run api:dev`, `npm run api:start` and their Nx targets launch the
API using the prepared database. They do not run migrations or seed data.
`./up.sh` applies migrations during local setup. After an upstream update that
changes database schemas, run `npx nx run api:db:migrate` before starting the
API. This explicit command uses `migrate.sh` without seeding application data.

API release startup runs `migrate.sh seed` before opening its HTTP listener.
After the database role check, the script migrates Consistency infrastructure
and each module, verifies trigger coverage, then seeds application data.
If any step fails, the release exits before starting the API.

Check startup ordering and failure handling with
`node --test tools/runtime/api-startup.test.mjs tools/runtime/warm-host.test.mjs`.
The deployed Host starts `warm-host.mjs` in the background. See the
[rollout checks](../deployer/README.md#docker-image-rollout) for readiness
and troubleshooting. Local development commands do not run the warmup.

`sync-next-static.mjs` maintains deployed Next.js assets. The AI Chat Widget
command below changes persisted content configuration through normal SDKs.
Neither command implements behavior by editing repository data snapshots.

## Local Host memory budget

`npm run api:dev` starts the API and `npm run host:dev` starts Next.js with
Turbopack. Run cold compilation and other project checks sequentially on a
memory-constrained machine. Next.js 16.4 uses automatic Turbopack memory eviction
after filesystem-cache snapshots and under system memory pressure. The retired
`SPS_HOST_TURBOPACK_MEMORY_MB` setting has no effect on this version.

`NODE_OPTIONS=--max-old-space-size=...` limits the Node heap; it does not cap
Turbopack's native allocations or the combined memory of the dev processes.
Measure the process tree through a cold page request, repeated navigation and
idle time. A dev-server Ready message alone does not verify page compilation.

Production keeps the existing Webpack build through `npm run host:build`.
The Host Nx build target explicitly sets `webpack: true`; development uses
Turbopack.

## Host startup

`npm run host:dev`, `npm run host:start` and `npm run host:build` use host.mjs to run their existing Nx
targets. The launcher disables experimental Node WebStorage during SSR and
preserves inherited NODE_OPTIONS, including the production heap limit.
Browser storage remains available in the browser. Wallet SDKs otherwise detect
Node 24 localStorage and can reject startup with getItem is not a function.

The launcher sets `NEXT_TELEMETRY_DISABLED=1` before the Next.js CLI starts.
Direct Host commands pick up the same setting from `apps/host/.env.development`
or `apps/host/.env.production`. This opt-out only affects Next.js usage statistics.

Production builds default to an 8 GiB Node heap. Set
`NODE_OPTIONS=--max-old-space-size=<MiB>` to choose a different limit. The launcher
preserves an explicit heap limit, including the Docker image's 16 GiB setting.

Check with `node --test tools/runtime/host.test.mjs`.

## Social chat Widget links

`social-widget-links.ts` transfers the chat list and overview bindings to RBAC
Widgets. Its input contains explicit `{ hostLinkId, socialWidgetId }` targets.
Preparation copies localized fields, admin title and class names to independent
`content-social-chat-default` Website Builder instances. Standard default RBAC
relations connect each functional Widget to its frame. Source Social Widgets
remain available and inactive Host associations preserve seed lookup keys.

Use the same environment, origin validation and manifest handling as AI Chat
Widget links:

```sh
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/social-widget-links.ts prepare /absolute/input.json /absolute/new-before-manifest.json
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/social-widget-links.ts apply /absolute/new-before-manifest.json
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/social-widget-links.ts rollback /absolute/new-before-manifest.json
bun test --tsconfig-override ./tsconfig.base.json tools/runtime/social-widget-links.test.ts tools/runtime/ecommerce-widget-links.test.ts
```

Ecommerce and Social commands share `module-widget-links.ts` for preparation,
CLI locking and progress persistence; the existing apply/rollback engine stays
in `widget-link-operations.ts`. A prepared manifest is bound to its migration and
API origin. Verify repeat apply, zero-operation prepare and rollback before
removing a compatible application version. Release in stages: make the new
variants available alongside the old composition, transfer bindings, then
remove the Host injection. Rollback after cleanup also restores the compatible
application version. Repository data snapshots are not migration inputs.

## Framework presentation and order maintenance

`framework-widget-links.ts` prepares contact changes and fixes order periods.
Deploy the matching Order schema, fixed-period writer, resource/byte guards,
SDKs and frontend variants before apply. The CLI requires operator credentials,
uses the normal server SDKs with no-store and binds its manifest to one API
origin. Use `--allow-api-origin` for a selected HTTPS deployment as above.

Input sections are optional; at least one is required:

```json
{
  "contact": {
    "hostLinkId": "EXACT_HOST_CRM_ASSOCIATION_ID",
    "crmWidgetId": "d947bcab-0873-40a5-8c91-66ec59c54c3b",
    "crmFormId": "744eb654-aac3-4aac-af93-f9fb5e290b23",
    "crmPresentationLinkId": "2ac1155e-f1b1-421d-9962-7d6e70d3d5e6",
    "sharedHeroWidgetId": "4e55875f-1298-4544-a61d-19af05367bef",
    "anchor": "contact"
  },
  "privateArticles": [],
  "freezeOrders": [
    {
      "subjectId": "EXACT_LEGACY_ORDER_OWNER_ID",
      "orderId": "EXACT_LEGACY_SUBSCRIPTION_ORDER_ID",
      "expectedUpdatedAt": "EXACT_ORDER_UPDATED_AT_FROM_SDK"
    }
  ]
}
```

The UUIDs describe the researched local demo graph. Supply the actual IDs from
the deployment being maintained, including the Host external association ID,
and any legacy Orders. Preparation checks ownership and existing Form links.

```sh
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/framework-widget-links.ts prepare /absolute/input.json /absolute/new-framework-manifest.json
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/framework-widget-links.ts apply /absolute/new-framework-manifest.json --exclusive-maintenance
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/framework-widget-links.ts verify /absolute/new-framework-manifest.json
npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/framework-widget-links.ts rollback /absolute/new-framework-manifest.json --exclusive-maintenance
bun test --tsconfig-override ./tsconfig.base.json tools/runtime/framework-widget-links.test.ts
```

Prepare reads the saved graph and writes a protected manifest without API
mutations. Contact receives an independent `content-feature-find-row` frame
using the existing localized Form copy, a functional RBAC Widget and exact
default relations to that frame and the existing CRM Widget. Hero, slides,
Form fields/options and their order remain unchanged. The existing CRM frame
association keeps its ID; the active Host link switches last and an inactive
legacy association preserves its natural key.

Leave `privateArticles` empty. The old command attempted to change a public
placement through a generic update. Create protected sections in the Article
editor or through the Subject SDK. The Article operation saves a protected
Widget and its private placement together.

Before starting the updated API on an existing installation, run this
read-only check against the active database. Adjust the table names if the
project overrides them.

```sql
SELECT p.id, p.we_br_me_wt_id
FROM sps_blog_as_to_we_br_me_wt_v5b AS p
LEFT JOIN sps_w_b_widgets AS w ON w.id = p.we_br_me_wt_id
WHERE p.variant = 'private'
  AND w.variant IS DISTINCT FROM 'content-protected-rich';
```

Proceed only if the query returns zero rows. Otherwise keep the previous
version in service, review the affected placements and give each private
section its own protected Widget. Check for shared public placements before
changing any Widget. Repeat the check and regenerate public snapshots with
the standard dump. Remove stale copies of both records from older public
seed sets and invalidate previously cached public responses.

Legacy period freeze uses only the operator Subject SDK
`ecommerceModuleOrderFreezeSubscriptionPeriod` with expectedUpdatedAt. It runs
before content writes, records readback and recovers an unknown outcome from
the fixed start/period fields. The tool never writes period timestamps through
generic Order CRUD. A nonmatching or unaccepted freeze stops apply.

Apply rechecks original records, recovers unknown create responses by
deterministic selectors, persists server-assigned IDs and resumes the same
manifest. Verify checks managed records, unchanged sources and frozen Orders. Files use mode 0600 and a per-manifest lock; their
before snapshots can contain protected content and must stay out of Git.

Rollback restores contact/Host presentation changes, refuses concurrent edits
and retains additive records. It retains private article classifications,
subscription requirements and fixed legacy periods. Reverting visual changes
does not republish protected data. Prepare a fresh manifest after rollback to
reuse those records; retain the original manifest for recovery.

Apply and rollback require an exclusive CMS maintenance window. Generic PATCH
validates required fields with a full writable record and can overwrite an edit
made between its verification read and write. Stop other CMS writers for this
API origin before passing `--exclusive-maintenance`, and keep them stopped until
verify completes. The API continues accepting requests during the command.
Preflight and readback detect observed changes; each manifest has its own local
process lock. An API with concurrent CMS writers needs conditional writes before
this cutover can run safely.

Before checking Blog, verify the saved public read policy for these exact GETs:

- `/api/blog/widgets-to-categories`
- `/api/blog/categories-to-website-builder-module-widgets`

The new curated views use these relations. Their count routes and the other
Blog relation reads were public in the local demo, but these two list permissions
were absent. For another deployment, create a missing permission only when its
saved Blog configuration requires public category content. Preserve an existing
role-bound policy. Blog filters private placements in its own repository.
Website Builder excludes protected Widgets from ordinary reads independently.
This configuration repair remains separate from visual rollback.

Run the following in the repository's operator SDK environment with the reviewed
API origin and credentials. It creates only missing exact GET permissions,
refuses ambiguous or role-bound policies, and verifies unauthenticated reads.
Then open Blog and a saved Blog category in the built Host.

```ts
import { api as permissions } from "@sps/rbac/models/permission/sdk/server";
import { api as rolePermissions } from "@sps/rbac/relations/roles-to-permissions/sdk/server";

const host = "http://localhost:4000";
const options = {
  cache: "no-store" as const,
  headers: { "X-RBAC-SECRET-KEY": process.env.RBAC_SECRET_KEY! },
};
for (const path of ["/api/blog/widgets-to-categories", "/api/blog/categories-to-website-builder-module-widgets"]) {
  const existing = await permissions.find({
    host,
    options,
    params: {
      filters: {
        and: [
          { column: "path", method: "eq", value: path },
          { column: "method", method: "eq", value: "GET" },
        ],
      },
    },
  });
  if (existing.length > 1) throw Error("Ambiguous read permissions");
  if (existing.length) {
    const bindings = await rolePermissions.find({
      host,
      options,
      params: { filters: { and: [{ column: "permissionId", method: "eq", value: existing[0].id }] } },
    });
    if (bindings.length) throw Error("Preserve the existing role-bound policy");
  } else {
    await permissions.create({
      host,
      options,
      data: { variant: "default", type: "HTTP", method: "GET", path },
    });
  }
  const response = await fetch(host + path, { cache: "no-store" });
  if (!response.ok) throw Error(`Public relation read failed: ${response.status}`);
}
```

## Curated Blog examples

`blog-example-content.ts` publishes an explicit six-article, three-category local
example set through server SDKs. Its `sps.blog-example-content-input.v1` input
names existing Category IDs, five new Article slugs, the preserved private
Article ID/slug, seven uploaded File IDs, the `sps-editorial` author, exact Blog
Widget curation, eight Article ID/slug pairs to retire and the two selected
public Social author-relation GET paths. Localized descriptions contain saved
TipTap JSON strings. Supply complete EN/RU copy; files must already exist.

```sh
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/blog-example-content.ts prepare /absolute/input.json /absolute/new-blog-manifest.json
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/blog-example-content.ts apply /absolute/new-blog-manifest.json --exclusive-maintenance
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/blog-example-content.ts verify /absolute/new-blog-manifest.json
bun test --tsconfig-override ./tsconfig.base.json tools/runtime/blog-example-content.test.ts
```

Prepare is read-only and refuses an existing manifest. Review its exact
retirement list and FK relation snapshots before apply. Keep other CMS writers
stopped through verify. The mode-0600 manifest records original versions,
server-assigned IDs and progress before each mutation; resume the same manifest
following an interrupted or unknown response. Repeat apply and a fresh prepare
must require zero writes.

The command checks the protected Article's subscription associations and full
Website Builder/File closure before writes and before retirement. Those records
remain unchanged. It creates real cover, author, avatar, category and Widget
relations and reads them back before deleting the eight explicit Articles.
Retirement refuses saved Website Builder/File associations that would leave
content orphaned. Product cross-promotion relations may cascade while their
Products remain. It never deletes Profiles, Files, Products or Website Builder
records. Existing role-bound GET permissions abort; missing selected author GET
permissions are additive and their anonymous reads are verified. Article
retirement has no automatic rollback; retain the before manifest and inventory.

For the researched local dataset, old Article
`abd1a6da-b3e0-4051-92b4-403829dfd81b` has public WB association
`8264f0d8-e472-42e6-aa17-0300c0b56553` to Widget
`802f309b-cd1e-43f7-a844-b03e95b67ba5`. Back up and inspect that root's incoming
and outgoing relations through SDKs. Resolve it through a separate explicit
content operation before prepare; delete the old root only when it is owned
exclusively by the retired example. Keep shared roots and descendants. The
publication command does not perform this cleanup. Its selected protected-graph
snapshot complements the deployed resource and media write guards; those guards
also reject public reuse of any other protected graph or byte-path alias.

## Platform example content

`platform-example-content.ts` applies an explicit saved-content graph for the
Framework shell, About, Authors, article form and curated catalog. It uses the
same SDK adapter and resumable operation engine as the Widget cutovers.

The `sps.platform-example-input.v1` input contains ordered `targets` with a unique
`key`, an entity, an exact selector and writable `data`. Existing targets may
also name their exact `id`. A `{"$ref":"earlier-key"}` value selects the actual
ID of an earlier target. The command records server-assigned IDs before writing
child relations. Mark an existing consumer with `switch: true` to update it
only after the additive records and links have read back. One record may have
only one target. Mark security configuration `retainOnRollback: true` when its
protection must survive a visual rollback.

`protectedSelections` is required. Each entry names an entity and exact equality
filters; an empty selector observes the whole collection. Preparation records
all matching rows, including an empty result. Apply verifies these collections
before writes, before switching existing consumers and after publication.
Observe the relevant Orders, Invoices, grants, balances, subscription references
and protected content graph. A protected record cannot also be a write target.
The private manifest can contain operational data; keep it out of Git and issue
attachments.

Targets marked `requiresCommercialConfirmation` require an explicit source,
Pro period and positive price, token-rate and pack values in
`commercialConfirmation`. Supply confirmed terms rather than placeholder prices.
The tool records this input; it does not infer a subscription period or invoke
checkout, fulfillment or token grants.

```sh
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/platform-example-content.ts prepare /absolute/input.json /absolute/new-before-manifest.json
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/platform-example-content.ts apply /absolute/new-before-manifest.json --exclusive-maintenance
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/platform-example-content.ts verify /absolute/new-before-manifest.json
API_SERVICE_URL=http://localhost:4000 npx dotenv -e apps/api/.env -- bun run --tsconfig-override ./tsconfig.base.json tools/runtime/platform-example-content.ts rollback /absolute/new-before-manifest.json --exclusive-maintenance
bun test --tsconfig-override ./tsconfig.base.json tools/runtime/platform-example-content.test.ts
```

Stop other CMS writers, billing jobs, webhook callbacks and authentication writes
for this local origin before exclusive maintenance, through final verify. The
flag acknowledges this window; it does not disable API jobs or provide a
transaction across HTTP calls. A running API without watch can still process
cron and webhook calls. Changes observed during the window abort publication.

Prepare reads APIs and creates a new mode-0600 manifest. Apply persists progress
around every mutation and refuses stale versions or ambiguous create recovery.
Resume the same manifest after an unknown response. Repeat apply and a fresh
prepare require zero writes. Rollback restores only changed existing records;
additive records and retained security configuration remain. Keep the original
manifest and deploy matching application code when restoring old variants.

## Page SEO publication

`page-seo.ts` fills existing Host Pages through their owning SDKs. An explicit
`sps.page-seo-input.v2` input defines each URL, editable Metadata fields
and a cover asset key. Every saved Page must have a definition; extra definitions
allow the same input to cover installations with different optional templates.
Static Metadata uses literals or masks into a Page JSON language map; dynamic
Metadata uses the content model’s localized JSON fields. An optional `page` object changes only that Page's title/description.

Assets name WebP files relative to the input, their SHA-256 and an `alt` map
keyed by language code. Use an empty string for a decorative image in that
language. An existing input with a single string keeps it as text of
undetermined language. The command verifies bytes before mutation, uploads Files
with a stable content-based slug, and links Metadata→File and Page→Metadata
with explicit ordering. Cover
lookups filter by the exact slug and read at most two rows, independently of the
size of the File library. Existing editorial Metadata and relations remain
available. A matching selected Metadata
is reused; unchanged repeat publication creates no records. Private Pages retain
their indexing/access policy. No permissions, content entities or seed snapshots
are changed.

Verification reads File IDs from the selected Metadata's cover relations and
the expected assets in batches of 100. It includes competing covers to validate
selection order without enumerating unrelated uploads.

```sh
API_SERVICE_URL=http://localhost:4000 bun --env-file=apps/api/.env --tsconfig-override tsconfig.base.json tools/runtime/page-seo.ts prepare /absolute/input.json /private/tmp/page-seo-local.json
API_SERVICE_URL=http://localhost:4000 bun --env-file=apps/api/.env --tsconfig-override tsconfig.base.json tools/runtime/page-seo.ts apply /private/tmp/page-seo-local.json
API_SERVICE_URL=http://localhost:4000 bun --env-file=apps/api/.env --tsconfig-override tsconfig.base.json tools/runtime/page-seo.ts verify /private/tmp/page-seo-local.json
```

Remote use requires HTTPS and `--allow-api-origin` equal to `API_SERVICE_URL`.
Prepare records originals in a mode-0600 manifest. Keep this private manifest
outside Git. Apply persists each create before and after the request; resume the
same manifest after interruption. An unknown Metadata/link create is recovered
only when exactly one new matching record exists; otherwise the command stops
for inspection. Avoid concurrent CMS edits during publication. Rollback restores
changed Page fields and removes only its new Page links after checking for edits;
additive Metadata and Files remain stored. Deploy first, then prepare/apply/verify
against the target database so startup seeding is included in the inventory.

## Page language consolidation

`page-languages.ts` repairs the earlier language-specific copies without changing
content snapshots. It runs against a loopback API on the target host with the
existing operator credentials. Prepare records all original Pages, Metadata and
associations in a new private manifest. Apply retains the oldest Page ID, moves
translated literal SEO fields into its JSON and replaces those Metadata fields
with square masks. Dynamic masks remain unchanged. Layout/Widget links must be
equivalent; conflicts and edits after preparation stop the operation. Metadata
and File records are retained. Repeating apply on the same manifest does no work.

For installations with URL/language duplicates, deploy the additive code and run
these stages with CMS writers stopped:

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx run @sps/host:models:page:repository-migrate --through=3
bun --env-file=apps/api/.env --tsconfig-override tsconfig.base.json tools/runtime/page-languages.ts prepare /private/tmp/page-languages-before.json
bun --env-file=apps/api/.env --tsconfig-override tsconfig.base.json tools/runtime/page-languages.ts apply /private/tmp/page-languages-before.json
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx run @sps/host:models:page:repository-migrate
```

The `--through` option runs an inclusive prefix of generated migrations through
Drizzle's journal. It does not rewrite SQL or journal files or roll back already
applied migrations. Here index 3 adds the JSON column; index 4 restores unique
URL after data consolidation. A fresh empty database can run all migrations.
Keep the manifest outside Git. Before reopening writers, verify one Page per
URL, both locales' HTML/SEO, default-language routing, masks, covers, sitemap,
hidden/noindex, and both admin editors. The retained language column is legacy
storage and does not select Page records or create language query parameters.

## Transferring deletions

Run migrations on every installation before the first transfer. Stop old
readers and writers before allowing the first deletion. An earlier build
can still display rows with a deletion time. Back up PostgreSQL and file
storage together and test recovery before changing the release.

1. Choose a stable, unique `SNAPSHOT_SOURCE` for the publishing installation.
   The default is its database name. Keep the same source across upgrades
   and renames. Never share it between unrelated installations.
2. Run `npx nx run api:db:dump` with an absolute `DUMP_SNAPSHOT_DIR` outside
   the repository. The default is `~/.local/state/sps/<database>/snapshot`.
   Use an empty directory on the first run. The complete snapshot includes
   all rows of entities with `repository.dump.active`, including private
   content, eligible file objects and deletion times. Set `DUMP_PUBLIC=false`
   to skip refreshing the separate public JSON files.
3. Copy the complete directory over a trusted private channel. Restrict its
   permissions to the deployment account. Do not commit it, place it in a
   public bucket or add it to the Docker build context. Verify the release
   UUID against the publisher. Checksums detect damaged files and do not
   authenticate the sender.
4. Set `SEED_SNAPSHOT_DIR` to the mounted absolute directory and
   `SEED_SNAPSHOT_RELEASE` to that UUID. Run `npx nx run api:db:seed` or use
   normal release startup. Set both variables or neither. Without them the
   API seeds the legacy public JSON. That path cannot transfer deletions.
   A missing or damaged configured snapshot stops the import. Only entities
   with `repository.seed.active` participate. An enabled row that needs a
   missing endpoint must be reconciled before retrying.
   To rehearse the import with the same environment, run
   `bun run src/db/seed.ts --verify-only` from `apps/api` on a test
   installation. This exercises the full import and rolls back database
   changes and newly copied objects. It requires a complete snapshot.
5. Compare active and deleted counts, inspect a protected page as a reader
   and a guest, and repeat the import. Verify record IDs, links and file
   access before admitting traffic. Inspect the Consistency coverage with
   `npx nx run @sps/providers-db:consistency-check`.

The first import can pair an active row by its configured key. Later ones
use the source ID and saved local ID, even after a slug change. Establish
that mapping before deleting records with different IDs. If a key has
several candidates, the first match is already deleted, or versions with
the same timestamp disagree, compare the two rows and their grants. Resolve
the conflict at the owner and export a new version. Never clear mappings to
force a retry.

A missing row means no change. To hide a record remotely, run **Delete**,
transfer the complete snapshot and verify the remote result. **Destroy**
physically removes a row only where it runs. If the source was destroyed
first, remove the remote copy manually. Check every installation, old
exports, object storage, logs and backups against the applicable retention
policy. Importing an old copy after destruction can recreate data.

Some links, including Host placements that select a Widget by module,
have no foreign key in PostgreSQL. Destroy checks these links even when
they are hidden. If a link blocks removal, inspect its owner and the other
endpoint. Remove the link first if it is obsolete. Restore the endpoint
temporarily if necessary to reach the link. Verify the next full import
against empty enabled tables as well as an existing installation. Existing
rows can hide an error in the order of imports.

To roll back after a deletion, isolate the deployment, restore the matched
database and object backup, remove the release mount and its variables,
and invalidate HTTP and Host caches before restarting the compatible build.
Do not start old readers against the new deletion state.

For downstream projects, regenerate every inherited table and migration,
check local fields in a round trip, and inspect custom SQL, overrides of
deletion methods, SDK wrappers and generated templates. Exercise a model
and a link with different IDs on each side. Verify that disabled entities
remain unchanged, including when legacy JSON files still exist.
