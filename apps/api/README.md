# Api app

## Environment

API and Host require one shared `HOST_SERVICE_REVALIDATION_SECRET` to
invalidate cached pages. Local setup generates it once. Deployed containers
check it before API migrations or Host warmup. `API_SECRET_STRENGTH=report`
cannot disable this requirement. See [Host revalidation](../../tools/deployer/README.md#host-revalidation-secret).

The API and its migrations use `DATABASE_USERNAME` and `DATABASE_PASSWORD`.
They check the authenticated PostgreSQL role before listening or running the
migration sequence. A missing pair, a privileged login or explicit role
memberships stop startup. For an old database, follow the
[ownership move](../../tools/deployer/README.md#moving-an-existing-installation-to-the-application-role).

On startup, `server.ts` imports the configured app, verifies the database
login, calls `consistencyMiddleware.start()` to check capture coverage and start its
workers, then opens the HTTP listener. An embedding server starts Consistency
after its role check. Project schedules are Agent records. Installations load
their project data through the repository seed or the owning SDK.

Audio transcription runs inside the API/RBAC message flow and uses:

- `OPEN_AI_API_KEY` - used by audio transcription and the default Knowledge embedding and file analysis provider.
- `OPEN_AI_TRANSCRIPTION_MODEL` - optional, defaults to `gpt-4o-transcribe`.

The shared exception filter emits one structured `api.error` record for every
exception it handles. Both the default console logger and `LOG_PROVIDER=pino`
write single-line JSON. The API generates a request ID and returns it in the
error response. On the server, search for this ID to find the route pattern,
method, HTTP status, category, elapsed time, source locations and, when
available, a verified Subject ID. A raw path, query, header, body, exception
message or SQL parameter can contain customer data. The incident record uses
allowlisted fields instead. An error raised before a route handler may have
fewer fields. Responses constructed without throwing do not pass this filter.
The shared logger also emits `runtime.error` for repository and background
errors. These records keep source locations and the active request and trace
IDs, when present. Error arguments, such as raw driver errors and their SQL
parameters, are not serialized. General application output remains restricted
to server operators. Each `errorEvent` emitted by either logger receives a
stable event ID, occurrence time and `diagnosticsVersion`. The optional
`DIAGNOSTICS_SOURCE` identifies this installation and environment for
the external collector. The collector validates that marker and the source,
projects safe fields again, and delivers events independently of business
request execution. Configure the same source for the API, collector and its
installation-scoped database grant.

`API_ERROR_DETAILS=brief` is the deployment default. The client receives the
request ID, route, method, status and a categorized error. For 5xx the brief
response exposes the category alone. `full` includes diagnostic details for
all callers. Use it on a private development machine. A request with the
operator credential also receives details. With no explicit setting,
development and test default to full and other environments to brief.

The server SDK factory propagates trace and parent IDs on calls to the
configured API host that already carry its operator credential. The receiving
API verifies the credential. An SDK exception can also link the caller's
incident to a `downstreamRequestId` from the failed response. Hand-written
fetches and separate user requests can start independent traces. Matching RBAC
Actions store their request and trace IDs. Chat message handling records its
processing stage, attachment count, total bytes and up to eight MIME families.

When `BUG_SERVICE_PROJECT`, `BUG_SERVICE_TELEGRAM_CHAT_ID` and
`BUG_SERVICE_TELEGRAM_BOT_TOKEN` are configured, each API process can send
one 5xx alert at a time. New alerts during an active send are skipped. Each
network call times out after three seconds; a Telegram chat migration allows
one further call. On failure the process pauses all alerts for
`BUG_SERVICE_REPORT_WINDOW_IN_SECONDS` (default 300, valid range 1–86400).
After success the same status, method and route are suppressed for that
window. The alert contains the project label, route pattern, method, status and
request ID. The local journal keeps the underlying incident independently.

See the [server incident runbook](../../tools/deployer/README.md#finding-an-api-error)
for storage, retention, SSH commands and access policy.

The server itself reads:

- `API_MAX_REQUEST_BODY_BYTES` - optional, defaults to `134217728` (128 MiB,
  the limit Bun applies without the option). A request whose `Content-Length`
  is larger is answered `413` before any route runs, and a body without a
  declared length is answered `413` once a route reads past the limit. Uploads
  pass through this server, so keep the value at least as large as the largest
  upload the deployment accepts.

`API_CORS_ALLOWED_ORIGINS` decides which browser origins the API, Telegram and
OpenAPI apps answer for credentialed cross-origin requests. It is optional and
holds a comma-separated list of origins written the way a browser sends
`Origin`: scheme, host and port, with no path and no trailing slash, for
example `https://example.com,https://admin.example.com`.

- Unset or empty, the default: every HTTP(S) origin is echoed in
  `Access-Control-Allow-Origin` with credentials allowed. Local development,
  Codespaces, Gitpod and tunnels rely on this.
- Set: only an origin equal to one of the entries is echoed. Any other origin
  gets no `Access-Control-Allow-Origin`, so the browser refuses a preflighted
  request and keeps every response from the calling page. List the host and
  every other front end that calls the API from a browser.

Requests without an `Origin` header, such as server-to-server calls, MCP and
scripts, are answered the same way in both modes. The three apps take the value
through `resolveCorsOrigin` in `@sps/backend-utils`.

Opaque `Origin: null` values (including sandboxed HTML previews) and malformed
origins never receive credentialed CORS access. A nonempty list of invalid entries
or separators denies all origins instead of enabling the permissive default.
CORS controls browser response access; it does not replace RBAC or prevent
non-browser requests and simple cross-origin writes. Configure the production
list explicitly.

## Admin V2 diagnostics

The API logs versioned errors to its normal output. In Swarm the collector
reads journald and writes selected fields to `sps_diagnostics.event` in
PostgreSQL. The admin page reads that index through the RBAC Subject SDK.
The API selects the installation using `DIAGNOSTICS_SOURCE` and returns
`Cache-Control: private, no-store`.

The collector imports the record format from the public
`@sps/backend-utils/diagnostics` entry point. This keeps the API logger and
WebSocket manager out of the collector process. The API uses the configured
`logger` from `@sps/backend-utils`. Provider tests use the same instance via
`@sps/backend-utils/logger` to avoid loading unrelated HTTP clients in Bun.

The usual HTTP permission resolver checks each GET under
`/api/rbac/subjects/diagnostics`. With no matching grant, the administrator's
`HTTP * *` permission provides access. To delegate log viewing, link the role
to GET permissions for `/events`, `/events/:uuid` and `/summary` under that
prefix. A role-less permission is public in RBAC, so these private operations
reject it even for a signed-in administrator. Link the permission to a role
or remove it to restore the default. The diagnostics SDK sends the caller's
bearer token only. Access to Admin V2, the Subject form and its relations
is checked separately. The recorded `subjectId` identifies
the caller of the original request and never authorizes the viewer.

Agent runs the independent `POST /api/agent/agents/diagnostics-purge-expired`.
Its permission grants no read access. The scheduler uses its existing operator
credential. No Agent call is needed to view logs.

- `/events` returns the newest matching rows first. Use the returned `until`
  with `nextCursor` as `cursor` for the next page. The maximum page size is 100.
- `/summary` returns time buckets, filter counts, routes and delivery coverage.
  Routes sort by the latest error first, then by route. This keeps pagination
  stable as older errors expire. Supply the same `until` and filters as the
  first page to align the chart.
- `/events/:eventId` returns the recorded diagnostic fields and events with
  the same request ID. Missing and expired events return 404.

The list and summary accept `period=hour|day|retention`. The default is one
hour, or 14 days for an exact UUID in `query`. Use `scope=requestId`,
`scope=subjectId` or `scope=both` to choose which IDs to match. The column
filters `status`, `route`, `event` and `summary` accept JSON arrays of strings
to include, or an object such as `{"exclude":["403"]}` to omit values
without restricting the rest of the results to the first 100 choices.
Use `"none"` for a missing status or route. Invalid queries return 400.

Reads have a five-second SQL statement timeout. An unavailable source returns 503. Records expire 14 days after occurrence, independently of the Agent's
physical cleanup schedule. See the [collector setup](../../tools/deployer/README.md#finding-an-api-error)
for source configuration, replay and coverage limits.

## Tests that combine modules and global middleware

Put tests that mount a module with global HTTP middleware in
[`specs/singlepage`](specs/singlepage) or, for database-backed checks, in
[`specs/integration`](specs/integration). Keep the service tests and their
fixtures in the owning module. Tests that render a module's result with a
Host route belong with the route in `apps/host`.

Nx includes test imports in the project graph. Importing global middleware
from an RBAC test would make RBAC depend on middleware that already uses
RBAC. Run `npm run check:module-dependencies` to see project cycles and the
separate module ownership findings.

## Purchase retries and cleanup

Run `npx nx run api:db:migrate` and enable `rbac-module-subjects-check` to
retry pending receipts and notifications and remove expired Actions.

## Testing retries across API processes

Start Host and two local API processes on distinct ports with the same migrated
development database, Redis, service credential and public API origin. Use
`MIDDLEWARE_HTTP_CACHE=true`, enable the `dummy` provider alongside `stripe`
for the free checkout, and leave external delivery and payment credentials
unset. The exception reporter has its own Telegram credentials. Override
`BUG_SERVICE_TELEGRAM_BOT_TOKEN`, `BUG_SERVICE_TELEGRAM_CHAT_ID` and
`BUG_SERVICE_PROJECT` with empty strings in the environment of the test
processes, including Host. Set each internal `API_SERVICE_URL` to the
process's own loopback URL. A shop with receipt templates requires the Host
renderer.

With the first API on port 4000 and the second on 4001, run

```sh
SCENARIO_REUSE_API=1 SCENARIO_SECOND_API_URL=http://127.0.0.1:4001 \
  npm run test:scenario:issue -- singlepagestartup 213
```

The [scenarios](specs/scenario/singlepagestartup/issue-213) use disposable
subjects, products and invoices. They check simultaneous purchases and cart
changes, duplicate payment confirmations, Telegram event identity and single
use of OAuth state and exchange codes. Telegram input starts at the application
boundary. The payment callback uses a local fixture.

The [subscription scenario](specs/scenario/singlepagestartup/issue-213/subscription/scenario.spec.ts)
starts with a daily order for 200 units. The price changes to 225 for the
next day. The buyer requests the next period through the order API. Both
processes confirm each invoice concurrently and receive a second delivery
of each callback. The buyer's history on both instances must show two
consecutive days. The two invoices must have one posting each, with one
access grant for the buyer. Setup supplies open Dummy invoices through
the operator API because ordinary Dummy checkout settles immediately.
This tests callback processing and renewal. It does not debit a real wallet.

To include the Knowledge recovery scenarios, start both API processes with
`KNOWLEDGE_EMBEDDING_PROVIDER=llm` and `LLM_SERVICE_URL=http://127.0.0.1:18765`.
Leave that loopback port free and set `SCENARIO_KNOWLEDGE_LLM_PORT=18765`
on the test command. The scenario starts its own gateway and verifies that
both APIs point to it before indexing any document. It checks recovery from
HTTP 401 and 429 on the second API and counts provider calls after a lost
response.

## Creating an administrator

Run `./create_env.sh` from the repository root. Set both entries in the private
`apps/api/.env` file (mode `0600`) before running `./up.sh`.

- `RBAC_SUBJECT_IDENTITY_EMAIL` selects the administrator. Use a mailbox you
  control. For a new Identity you attest to ownership during installation.
- `RBAC_SUBJECT_IDENTITY_PASSWORD` supplies the initial password only when
  creating a new Identity. Use at least 8 characters and at most 72 UTF-8 bytes.
  Write the literal value on one line without quotes. Characters such as
  `#`, `$` and `=` are part of the password.

The environment generator accepts both variables when first creating the
file. By default both entries are blank. Existing files take precedence.
`./up.sh` runs migrations, then seed and the administrator command for a
configured pair. Two empty entries or the old `admin@example.com` placeholder
skip administrator creation. Use `RUN_SEED=true ./up.sh` to load the repository
data with both fields empty. An incomplete pair stops setup.

On a seeded database run `./apps/api/create_rbac_subject.sh` to apply the
configuration directly. Bun uses the database application role and server-side
RBAC services. API, Host, SES and an operator key are unnecessary.

| State for the normalized email                                                                      | Result                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No matching sign-in method                                                                          | `created`. A new Subject and verified password Identity use the configured credentials.                                                                        |
| Verified password Identity and a linked Subject                                                     | `reconciled`. Keep both IDs, credential, dates and existing grants. Restore missing registration roles, `admin`, personal profile links and owner permissions. |
| Verified password Identity without a Subject link                                                   | `reconciled`. Attach the same Identity to a new Subject with its own profile and roles. Keep the existing password.                                            |
| Ambiguous ownership, unverified address, incomplete stored credential or a conflicting Google login | Fail without granting access. Resolve the sign-in methods or verify the address first.                                                                         |

**The email controls who gets administrator access.** An existing verified
password account at that address receives the role even if its password
differs from the configured value. Changing the password in account settings
survives retries. Deleting the Identity makes the configured password active
again on the next run. Changing the address in the file provisions the newly
selected account and leaves previous grants intact.

Clear both entries before permanent revocation, deletion or a mailbox change.
Review detached Subjects and their roles separately. The command never
guesses their ownership or deletes them. The [scenario runner](specs/scenario/README.md)
uses `SCENARIO_ENSURE_SUBJECT=1` to verify sign-in for an existing test
account. Administrator provisioning belongs to the setup command above.
Use dedicated disposable buyers for scenarios that modify a cart or chat.

## Guidelines

- `apps/api/app.ts` hosts all module HTTP routes. Register each module's public backend app in `apiModules`.
- Module structure:
  - `backend/repository/database`: Drizzle schema (`fields/`, `schema.ts`), migration config, optional seed/dump data, exported via `index.ts`.
  - `backend/app/api`: Inversify bootstrap binding `Repository`, `Service`, `Controller`, `Configuration`, `App`; controllers extend `RESTController`, services extend `CRUDService`, repositories extend `DatabaseRepository`.
- Instantiate global middleware from `libs/middlewares` only in `apps/api`. CORS handles preflight. The API opens the Consistency context and checks RBAC before serving public files, Consistency requests or module routes. Observer, revalidation, action logging and the HTTP cache wrap module routes. Modules must never import global middleware directly.
- When adding a model/relation:
  1. Implement repository schema/migrations.
  2. Implement backend app (bootstrap + DI bindings).
  3. Export bootstrapped `app` (`const { app } = await bootstrap();`).
  4. Register the app in the module’s `apps.ts` aggregator and mount it in `apps/api/app.ts`.
  5. Update Nx targets (`repository-generate`, `repository-migrate`, seeds/dumps) if necessary.

## Patterns

### Unified API host and module-mount pattern

`apps/api/app.ts` registers middleware and mounts the public module apps through
`mountApiModules(app, apiModules)`. Each module's key names its HTTP prefix
under `/api`. File Storage also serves public assets at `/public`.

### Modular App aggregator inside each backend module

Pattern:

- Root module app contains an `Apps` class with an `apps[]` list.
- Each entry describes `type`, `route`, `app`.
- Mounting is done via `this.hono.route(app.route, app.app.hono)`.

Examples:

- `libs/modules/ecommerce/backend/app/api/src/lib/apps.ts`
  - `:55` — route `/products`
  - `:135` — route `/products-to-file-storage-module-files`
- `libs/modules/file-storage/backend/app/api/src/lib/apps.ts`
  - `:17` — route `/files`
- `libs/modules/ecommerce/backend/app/api/src/lib/app.ts:65`
- `libs/modules/file-storage/backend/app/api/src/lib/app.ts:65`

### Standard backend scaffold for model/relation (shared inheritance)

Base template in most models/relations:

1. `App extends DefaultApp`
2. `Controller (singlepage) extends RESTController`
3. `Service (singlepage) extends CRUDService`
4. `Repository extends DatabaseRepository`
5. `Configuration extends ParentConfiguration`
6. `bootstrap.ts` with Inversify `ContainerModule` and DI bindings

Examples:

- Product model:
  - `.../product/backend/app/api/src/lib/app.ts:7`
  - `.../product/backend/app/api/src/lib/controller/singlepage/index.ts:7`
  - `.../product/backend/app/api/src/lib/service/singlepage/index.ts:7`
  - `.../product/backend/app/api/src/lib/repository.ts:7`
  - `.../product/backend/app/api/src/lib/configuration.ts:11`
  - `.../product/backend/app/api/src/lib/bootstrap.ts:13`
- Products-to-file-storage relation:
  - `.../products-to-file-storage-module-files/backend/app/api/src/lib/app.ts:7`
  - `.../controller/singlepage/index.ts:7`
  - `.../service/singlepage/index.ts:7`
  - `.../repository.ts:7`
  - `.../configuration.ts:11`
  - `.../bootstrap.ts:13`
- File model:
  - `.../file/backend/app/api/src/lib/app.ts:7`
  - `.../repository.ts:7`
  - `.../configuration.ts:11`
  - `.../bootstrap.ts:13`

Repository scan (`rg`):

- `extends DefaultApp`: `146` files
- `extends RESTController`: `146` occurrences (primary singlepage pattern)
- `extends CRUDService`: `146` occurrences
- `extends DatabaseRepository`: `146` occurrences
- `Configuration as ParentConfiguration`: `146` files
- `new ContainerModule` in backend bootstrap: `161` files

### Startup -> Singlepage proxying

Common pattern:

- `controller/index.ts` exports startup controller.
- `service/index.ts` exports startup service.
- Startup class inherits from singlepage class.

Examples:

- `.../product/backend/app/api/src/lib/controller/index.ts:1`
- `.../product/backend/app/api/src/lib/controller/startup/index.ts:8`
- `.../product/backend/app/api/src/lib/service/index.ts:1`
- `.../product/backend/app/api/src/lib/service/startup/index.ts:6`

Same pattern in relation/file.

### Repository database pattern (Drizzle + zod + migrate config)

#### Model schema pattern

- `schema.ts` defines `moduleName`, `table`, `pgTableCreator`.
- Fields are moved to `fields`.

Examples:

- Product:
  - `.../product/backend/repository/database/src/lib/schema.ts:4`
  - `.../product/backend/repository/database/src/lib/fields/singlepage.ts:4`
- File:
  - `.../file/backend/repository/database/src/lib/schema.ts:4`
  - `.../file/backend/repository/database/src/lib/fields/singlepage.ts`

#### Relation schema pattern (inline fields + cross-module FK)

- Relation can define fields directly in `schema.ts` and reference tables from other modules.
- Example:
  - `.../products-to-file-storage-module-files/backend/repository/database/src/lib/schema.ts:2` import `Product`
  - `.../schema.ts:3` import `FileStorageModuleFile`
  - `.../schema.ts:17-24` FK `productId -> Product.id`, `fileStorageModuleFileId -> FileStorageModuleFile.id`

#### `index.ts` pattern in database

- `createInsertSchema` / `createSelectSchema` + export `IInsertSchema` / `ISelectSchema`.

Examples:

- Product: `.../product/backend/repository/database/src/lib/index.ts:6`
- Relation: `.../products-to-file-storage-module-files/backend/repository/database/src/lib/index.ts:5`
- File: `.../file/backend/repository/database/src/lib/index.ts:6`

Scan:

- `createInsertSchema` in `backend/repository/database/src/lib/index.ts`: `146` files

#### `config.ts` migrate pattern

- `MigrateConfig` from `@sps/shared-backend-database-config`.
- Defines `schemaPaths`, `migrationsFolder`, `migrationsTable`.
- Schema/table changes must be followed by the matching Drizzle generation command, not manual edits to migration artifacts. Use `npx nx run @sps/<module>:models:<model>:repository-generate` for a model, the corresponding relation `repository-generate` target for a relation, or `npx nx run api:db:generate` only when intentionally regenerating every repository migration.
- Do not hand-create or hand-edit migration SQL, `migrations/meta/*` snapshots, or `_journal.json`; only review and adjust generated output if the generation command produced it.

Examples:

- Product: `.../product/backend/repository/database/src/lib/config.ts:1`
- Relation: `.../products-to-file-storage-module-files/.../config.ts:1`
- File: `.../file/backend/repository/database/src/lib/config.ts:1`

### Seed orchestration pattern and cross-module transformers

#### Global seed orchestration (`apps/api`)

- `apps/api/src/db/seed.ts` imports module apps and runs seeding in phases:
  - first `type: "model"`
  - then `type: "relation"`

Examples:

- `apps/api/src/db/seed.ts:7` — `ecommerceApp`
- `apps/api/src/db/seed.ts:8` — `fileStorageApp`
- `apps/api/src/db/seed.ts:138` — `ecommerceApp.seed({ type: "model" ... })`
- `apps/api/src/db/seed.ts:174` — `fileStorageApp.seed({ type: "model" ... })`
- `apps/api/src/db/seed.ts:308` — `ecommerceApp.seed({ type: "relation" ... })`

#### Relation seed linkage to models from another module

- `products-to-file-storage-module-files` configuration uses `transformers` and `filters` to resolve new IDs from seed outputs of `product` and `file`.

Example:

- `.../products-to-file-storage-module-files/backend/app/api/src/lib/configuration.ts:34-46`
- `.../configuration.ts:52-67`
- `.../configuration.ts:73-105`

### SDK

#### SDK model pattern

- Unified shape:
  - `IModel` comes from backend repository database type
  - `serverHost`, `clientHost`, `route`, `options`

Examples:

- Product: `.../product/sdk/model/src/lib/index.ts:14-20`
- Relation: `.../products-to-file-storage-module-files/sdk/model/src/lib/index.ts:14-20`
- File: `.../file/sdk/model/src/lib/index.ts:14-26`

#### SDK client pattern

- `"use client"`
- `factory` + `queryClient`
- re-export `{ Provider, queryClient }` from shared frontend client api

Examples:

- Product: `.../product/sdk/client/src/lib/singlepage/index.ts:1-23`
- Relation: `.../products-to-file-storage-module-files/sdk/client/src/lib/singlepage/index.ts:1-21`
- File: `.../file/sdk/client/src/lib/singlepage/index.ts:1-23`

#### SDK server pattern

- `factory` from `@sps/shared-frontend-server-api`

Examples:

- Product: `.../product/sdk/server/src/lib/singlepage/index.ts:1-19`
- Relation: `.../products-to-file-storage-module-files/sdk/server/src/lib/singlepage/index.ts:1-17`

Variation:

- File server SDK extends base `factory` with custom actions:
  - `createFromUrl`, `generate`
  - `.../file/sdk/server/src/lib/singlepage/index.ts:10-41`

Scan:

- `sdk/client/singlepage` with `@sps/shared-frontend-client-api`: `146`
- `sdk/server/singlepage` with `@sps/shared-frontend-server-api`: `146`

### Backend variation pattern: extended controller on top of RESTController

Most singlepage controllers are "empty" and only inherit `RESTController`.
But some models (example: `file`) extend routes with additional handlers.

File example:

- `.../file/backend/app/api/src/lib/controller/singlepage/index.ts:20-56` (added `/generate`, `/create-from-url`)
- Custom handlers:
  - `.../singlepage/create/index.ts`
  - `.../singlepage/update/index.ts`
  - `.../singlepage/delete/index.ts`
  - `.../singlepage/create-from-url/index.ts`
  - `.../singlepage/generate/index.ts`
