# PostgreSQL consistency storage

The `sps_consistency` schema stores resource generations, a transactional outbox,
a delivery journal and temporary query registrations. It is infrastructure;
model CRUD routes and data snapshot seeding do not expose these tables.

Shared runtime code imports `ConsistencyStore` through
`@sps/providers-db/consistency`. This entry point loads the class without
initializing the application Drizzle database. Constructing the store requires
the configured application database credentials. The `@sps/providers-db` entry
point also initializes the application database and is intended for database
consumers such as migrations and API database composition.

Import `DiagnosticsStore` and `InvalidDiagnosticsQuery` from the public
`@sps/providers-db/diagnostics` entry point. It also avoids initializing
the application database on import. The collector can then connect with
its own restricted database credentials.

## Model and relation changes

Define framework fields in `fields/singlepage.ts` and project extensions in
`fields/startup.ts`. Capture reads the resulting Drizzle Table and the entity's
SDK route. This also applies to new models and relations in the Startup module.
For example, after adding a column to Startup Widget, run:

```sh
npx nx run @sps/startup:models:widget:repository-generate
npx nx run api:db:migrate
npx nx run @sps/providers-db:consistency-check
```

Commit the Widget field definition and the migrations in the Widget repository.
Other entities keep their own histories. When upstream and a project both add
migrations to the same entity, follow the [adapt-upstream procedure for divergent
Drizzle migrations](../../../.agents/workflows/engineering/adapt-upstream.md#divergent-drizzle-migrations).

During deployment the provider installs the shared PostgreSQL functions first.
Each entity then applies its DDL and registers its table, effective column names
and SDK topic. The migrator repairs missing or outdated triggers. A changed
migration revision, registration or repaired trigger invalidates cached reads
of that table. The revision and invalidation are committed together. The first
deployment of revision tracking invalidates each migrated table once.

After the entity migrations, `consistency-finalize` verifies coverage and
invalidates old registrations for tables removed from both PostgreSQL and the
project. Custom deploy scripts should use the same order as `migrate.sh`.
API startup and the read-only `consistency-check` discover the project catalog
from the source tree shipped in the API image. Both verify the topic, column
mapping, row and truncate triggers, captured UUID columns and composite text
indexes.

## Infrastructure changes

For changes to the provider schema or to the shared trigger functions, run:

```sh
npx nx run @sps/providers-db:repository-generate
npx nx run api:db:migrate
npx nx run @sps/providers-db:consistency-check
```

A change to the functions generates a provider migration and resets the global
epoch. Earlier releases included full table catalogs in those SQL migrations.
Leave applied migrations intact. If a fork already applied a locally generated
provider migration, retain its SQL and journal entry when merging. Before
accepting deletion of a locally modified `capture.json`, check that each
project-owned entry has its Drizzle Table and SDK route in the source tree.
New entity changes use the entity journal only.

## Writes and delivery

Row triggers update generations and append outbox keys in the writer's SQL
transaction. They cover inserts, updates, deletes, raw SQL, upserts and FK
cascades. A statement trigger covers TRUNCATE. The journal stores equality
fingerprints and collection shard keys. Generation rows are retained, including
deletion tombstones.

The row trigger captures UUID columns and composite unique indexes over
non-null `text` columns with deterministic collations. Partial and expression
indexes are excluded. For example, an exact Permission read tracks one hash of
the type, method and path, plus the table reset key. Renaming a path bumps both
the old and the new hash in the same transaction. The repository checks the
installed trigger arguments once per table. If the trigger lacks these keys,
or the query omits a required equality, text filters retain collection coverage.

A PostgreSQL transaction advisory lock fences dispatchers. The lock spans
sequence allocation, delivery insertion and processed checkpoint commit; it
has no expiring application lease that an old leader can outlive. A failed
transaction releases the lock and leaves its outbox entries pending. External
Next invalidation occurs before delivery commit and can repeat after failure.
The runtime retries failures with backoff up to 30 seconds.

Events from a short transaction are coalesced within the claimed batch. The
journal sequence is assigned after the outbox commit is visible, so a slow
writer is not skipped behind a faster writer. Each API process reads the
journal independently. LISTEN/NOTIFY wakes it; a one-second control poll
recovers missed notifications.

Delivery retention is seven days. Unprocessed outbox entries are not removed.
Identical query/auth/version registrations reuse one opaque ref. The ref
has a renewable five-minute lease. Consistency retains the dependencies of
tagged Host queries for 49 hours. A guest read cached for almost a day can
feed a new document that stays fresh for another day. During a rolling
upgrade, cleanup extends shorter registrations from the previous API
before they expire. This does not renew access to a ref. Other registrations
keep the database default of 12 hours and 7 minutes.
`ConsistencyStore.status()` reports epoch, newest/oldest cursor and outbox lag.
`npx nx run @sps/providers-db:consistency-status` also reports pending writes,
active/retained refs, generations and delivery rows. The operator-only API
`GET /api/consistency/status` adds process memory, subscriptions, delivery and
cache/shadow counters. It returns no descriptors, tokens or entity bodies.

## Lease renewal

`ConsistencyStore.renew()` uses a `READ COMMITTED` transaction to lock active
registrations for the caller's `auth` in ascending `ref` order. After acquiring
the locks, the store computes one five-minute expiry for the batch. The `UPDATE`
skips leases expired at `statement_timestamp()` and compares dependency versions
in the write statement's snapshot. Missing generations have version `"0"`. Each
renewed registration is retained until at least two minutes after its new expiry.

After commit, the store uses `UPDATE ... RETURNING` to build `renewedRefs`. The
client rereads the remaining refs listed in `refs`. Both arrays preserve input
order and repeated refs.

The store passes serialized registration fields as text for PostgreSQL to parse
as JSON. When a registration reuses a fingerprint, the store repairs any
dependencies, collections or tags stored with the wrong JSON type. Renewal
returns refs with non-object dependencies in `refs` for the client to reread.

After a PostgreSQL deadlock (`40P01`), the store rolls back and retries the
renewal transaction up to twice. Each attempt locks the rows again, computes a
new expiry and checks eligibility at the write. If the third attempt also
deadlocks, the store logs `consistency.renew.exhausted` with `event`, `occurredAt`,
`code` and `attempts`, then rethrows the last database error. Other errors go
straight to the caller.

## Maintenance

Redis contains disposable response envelopes. Clearing it causes cache misses;
it does not reset PostgreSQL generations or the replay journal. Never remove
generations while older refs or responses can remain valid. After maintenance that bypasses capture, restore and verify triggers while
traffic is stopped, then run `npx nx run @sps/providers-db:consistency-reset`.
The command invalidates the Next root layout and registered tags, increments
every resource reset generation, changes epoch and expires old capabilities.
It queues a durable reset for the legacy bridge. A failed Next invalidation
keeps the database reset uncommitted; the command can be repeated. It does not
delete user records or generation tombstones. Reopen traffic after success.
