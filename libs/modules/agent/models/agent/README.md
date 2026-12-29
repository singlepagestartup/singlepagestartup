# Agent Model

## Backend service

Agent startup subclasses that declare a constructor call
`super(repository, telegramConversationRuntime)`. Agent obtains domain
services from its API assembly. For example, startup methods can call
`this.modules.ecommerce.order.findById({ id })` and access the current
project's Order methods through the same path. Migrate calls to the former
`ecommerceModule` accessor to `this.modules.ecommerce`.

## Purpose

Agents define automated jobs (cron-like tasks) with a title, interval, and
configuration metadata used by the automation layer.

## Fields

- `title`: agent title.
- `adminTitle`: title shown in admin interface.
- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant/style.
- `slug`: URL-friendly unique identifier.
- `interval`: execution interval string for scheduled runs.

## Variants

- `default`: placeholder runtime variant (no rendering logic yet).
- `find`: data-fetch wrapper for querying agents.
- `admin-select-input`: admin UI select input for linking agents.
- `admin-table-row`: admin UI row for agent listings.
- `admin-form`: admin UI create/edit form.
- `admin-table`: admin UI table for browsing agents.

## Scheduled Run Lifecycle

`POST /api/agent/agents/cron` accepts an empty request with the operator
credential in `X-RBAC-SECRET-KEY` and returns HTTP 204. A Subject role cannot
grant this operation. The server crontab calls it once per minute. On this route,
the Agent middleware admits one tick per calendar minute per API process.
Repeat requests skip the queue, observer, revalidation and action log.
The route chooses the jobs from the configured agents. A caller cannot
choose a job or force one to run early.

Each scheduled slug has one durable Broadcast message in the `cron` channel. Replicas use a
short PostgreSQL transaction to check available slots and reserve due jobs.
The transaction commits before the API dispatches any work. Agents that have
never run go first, followed by those that have waited longest. A finished
job is eligible at the next occurrence of its cron expression after completion.
Each tick uses one schedule cutoff as it fills newly freed slots.

The API sends its internal RBAC credential, the reserved run ID and
`X-SPS-AGENT-JOB-ID` to the agent handler. The job ID identifies a scheduled
occurrence. After lease loss the next owner receives a new run ID and the
same job ID. Use the job ID together with the affected resource and operation
for external idempotency. Only the current run ID may acknowledge the lease. Bind the exported `AgentRun` middleware to custom scheduled
handlers, as the built-in routes do. It starts that ID once, renews its lease while working,
and records completion even if the dispatching HTTP client has timed out. A
crashed process stops renewing. After the lease expires, a later tick can
reclaim the job when its schedule allows. If a worker loses the database
connection for longer than the lease while an external side effect is in
progress, recovery can repeat that effect. Handlers that charge or send
messages need their own deduplication at that boundary.

Subscribers to the `cron` channel can read the current run ID and its result
from the same message. On first use, the scheduler reads the most recent
ordinary cron message for each missing slug to preserve existing schedules.
Routine message expiry leaves the durable delivery in place. See the
[Broadcast Message contract](../../../broadcast/models/message/README.md).

- `AGENT_CRON_MAX_CONCURRENCY` (default 3) limits active scheduled jobs across
  replicas, including handlers still working after the HTTP timeout. Set it to
  1 to run one job at a time. With multiple slots, the RBAC order check can
  start before Ecommerce changes an unpaid order to `canceling`. In that
  case RBAC can finish the cancellation on its next scheduled run.
- `AGENT_MAX_DURATION_IN_SECONDS` (default 5400) is the recovery window after
  the last heartbeat. The renewal interval is one third of that window,
  capped at 30 seconds.
- `AGENT_CRON_DISPATCH_TIMEOUT_IN_SECONDS` (default 10) bounds the dispatcher's
  wait for the HTTP response.
- `AGENT_PAGE_CACHE_MAX_CONSECUTIVE_FAILURES` (default 10) stops page warming
  after consecutive failures. A superseded page-cache run stops between URLs.

## Host cache warmup

A deployed Host runs the operator-only
`POST /api/agent/agents/host-module-page-cache` after the Host and API
readiness checks. The deployment request revalidates each localized Page
path before fetching it. If the Agent is busy, the background Host task
retries after checking that the deployment is still current.

The scheduled Agent uses the same endpoint with a validated run ID. It
visits every eligible URL without forcing revalidation. Host can serve
fresh entries and regenerate missing, invalidated or expired entries.
The first scheduled run waits for its cron minute.

The Agent reads `/robots.txt` and `/sitemap.xml` through the internal Host
address. For a sitemap index it visits each distinct local part from 1 to 100.
It ignores foreign origins and refuses redirects. The Agent then reads
localized HTML for Page URLs, including available `noindex` shells.
An empty list of languages skips that page. Technical routes
have no language prefix. They require no Page records.

A technical failure yields 502 even if the remaining HTML requests succeed.
The ordinary consecutive failure limit still applies. A direct run and a
scheduled run cannot overlap in the same API process. Overlapping direct
requests return 409. This guard is local to the API process. Projects with
multiple API replicas should coordinate triggers across replicas.

The warmup reads the site without sending notifications to IndexNow.
The nightly IndexNow schedule is independent.

## Seeded Agents

The repository ships the agent rows below; `npx nx run api:db:seed` creates
them and the cron dispatcher runs each one on its interval.

- `billing-module-payment-intents-check` (`* * * * *`).
- `ecommerce-module-orders-check` (`* * * * *`).
- `host-module-page-cache` (`15 */6 * * *`) warms Page URLs every six hours.
- `diagnostics-purge-expired` (`*/5 * * * *`) deletes events that reached
  14 days since occurrence. The scheduler uses its normal operator credential.
  A manual POST requires a private RBAC grant for the cleanup route.
  Reading the log grants no permission to run cleanup. The job uses the
  installation's `DIAGNOSTICS_SOURCE`. Without it the job returns `skipped: true`.
  Each run takes up to ten batches of 500, stopping between batches after
  five seconds. Overlapping workers skip locked rows. Check the source's
  `sps_diagnostics.cleanup` row for the last success and remaining backlog.
  After upgrading, seed the Agent model and verify this slug has the
  five-minute schedule. A missed run leaves expired events hidden on read.
- `host-module-page-indexnow` (`0 1 * * *`) checks public Page content and
  submits new and changed URLs to IndexNow at 04:00 Moscow time. The Page
  service requires the configured production key and matching Host release ID.
  The initial scan establishes its baseline.
- `rbac-module-subjects-check` (`* * * * *`) processes Subject orders, retries
  pending receipt and notification jobs, retires completed purchase attempts
  and removes expired Actions. See [checkout retention](../../../rbac/models/subject/README.md#ecommerce-checkout-routes).
- `rbac-module-subjects-delete-anonymous` (`0 0 * * *`): deletes one bounded
  batch of inactive anonymous subjects per run by calling
  `POST /api/rbac/subjects/delete-anonymous`. The retention rules and the batch
  size belong to the rbac module; see
  `libs/modules/rbac/models/subject/README.md`.

Projects that run paid RBAC work can add an Agent with slug
`rbac-module-executions-check` and an interval such as `* * * * *` in the
Agent admin or SDK. An empty interval pauses the schedule. The handler
delegates each tick to the RBAC Execution worker. Export the Agent with the
project's regular dump to reproduce its interval on another installation.

## Telegram Thread Commands

The singlepage agent service owns Telegram thread commands:

- `/threads` lists `social.thread` records for the current `social.chat`.
- `/thread_new <title>` creates a thread through the RBAC thread create flow.
- `/thread_rename <title>` renames the current non-default thread through the
  RBAC thread update flow.
- `/thread_delete confirm` deletes the current non-default thread through the
  RBAC thread delete flow.

Commands must run from the sender subject, resolved from the incoming
`social.message`, not from the Telegram adapter process identity. Replies must
be created through the thread-aware Telegram bot reply path so they remain in
the command thread.

`apps/telegram` must not call RBAC thread find/create/update/delete for these
commands. It remains responsible for Telegram auth/bootstrap and incoming
message/action ingestion only.

## Telegram Command Registry

The SinglePage Agent service exposes protected Telegram command definitions with
a Telegram menu description and an explicit target: `telegram-bot` or
`artificial-intelligence`. System commands provide Agent handlers; `/learn` is
routed to an AI profile and is executed by the shared RBAC/OpenRouter learning
flow.

The Singlepage service applies `getStartupTelegramCommandDefinitions()` after
the default definitions. The hook returns an empty list until a project
overrides it in its Startup service. Matching names merge field by field.
A project can change a description while keeping the framework handler.
New names extend the registry, and `enabled: false` removes a definition.
Telegram transport accepts generic `/command@bot` syntax, so startup commands
require no changes in `apps/telegram`.

`GET /api/agent/agents/telegram/commands` serializes the effective registry to
Telegram-compatible command names and descriptions. On transport startup,
`apps/telegram` reads that endpoint through the Agent server SDK with the
internal RBAC service key and calls `setMyCommands` before setting the webhook.
This keeps Agent as the command source of truth while preserving the application
boundary and startup DI override.

## Telegram Assistant Conversation

The built-in `/assistant` definition starts
`telegram-assistant-profile-management` inside the SinglePage Agent service.
The same registry owns `/cancel`, `/exit`, and `/stop`; the Telegram adapter
persists these commands like every other inbound message and never owns a
parallel conversation registry.

The conversation runtime is an explicitly singleton-scoped, replaceable
in-memory store. Its canonical key is `social.chat.id + social.thread.id +
sender social.profile.id`. Records contain only transient navigation/editor
state, a session nonce, a monotonic revision, presentation message identity,
and a 30-minute idle expiry. Per-key transition serialization and callback
revision reservation make repeated clicks stale before domain mutations run.

Every page reloads mutable data through subject-scoped RBAC server SDKs signed
for the sender subject. Profile selection and authorization are therefore
rechecked at the domain boundary instead of being trusted from callback data.
Agent resolves server data and builds the complete text plus inline keyboard
before publishing the first Social presentation message; no loading placeholder
is created. Navigation edits that message when possible, while a complete
replacement invalidates older controls. Restart/expiry recovery is to run
`/assistant` again, and a future distributed store can replace the current store
through DI.

Profile editing is a prefilled four-field draft. The sender can keep each
current value, clear optional subtitle/description values, review the complete
draft, and then save explicitly. The save re-reads authorization and merges the
Russian draft into the latest localized profile fields. MCP changes preserve
unknown stored identifiers while allowing only catalogued descriptors to be
toggled.

Assistant home resolves the latest profile avatar relation through Agent read
services. Telegram shows whether the avatar is configured and provides an
inline link to the same File Storage image rendered by the web profile sidebar.
