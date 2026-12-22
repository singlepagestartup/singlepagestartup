# Revalidation transport

Host mounts Revalidation once in `apps/host/app/[language]/layout.tsx`, so every Host page,
including account settings, shares one `/ws/revalidation` connection. React Query owns API results;
`globalActionsStore` holds compact consistency diagnostics and legacy events. Entity
bodies never travel through this shared socket.

## Query capabilities

A tracked API GET returns `x-sps-consistency`, a base64url JSON header containing
protocol version 1, epoch, an opaque query ref, cursor and lease expiry. Its full
dependency descriptor remains in PostgreSQL. Refs are bound to the request's
hashed authorization partition. Operator-secret responses are service-only.

The shared SDK transport registers metadata after successful JSON parsing. The
query lifecycle matches the full URL/params and API origin; keys also separate
principals. Host subscribes active query refs with the current JWT and replay
cursor. The server verifies the JWT and the ref's partition. A Thread ID alone
never grants a subscription.

The server compares each ref's observed versions on every subscribe, even when
the connection cursor has advanced through another query. This covers a GET
that completes after a newer notification. Invalidation frames carry only refs,
epoch and delivery cursor. Active matching queries refetch; inactive cached
queries become stale without an immediate request. Repeated invalidations share
one fetch and a pending follow-up flag.

A ready frame identifies the refs accepted by the connection. Legacy topic and
route invalidation is suppressed only for those queries while their lease is
valid. Up to 100 active refs use a subscription frame; additional queries retain
legacy matching and participate in batched recovery checks.

## Recovery and access

Heartbeat and lease renewal run every 15 seconds. Dispatcher lag above two
seconds reports degraded even while the socket is open. A visible online tab
checks authoritative query versions every 15 seconds while disconnected,
degraded or missing heartbeats. Focus, online and visibility restoration force a
check. Two missed heartbeats close the socket; reconnect uses exponential
backoff and jitter.

The version-check endpoint does not depend on outbox delivery progress. Old or
missing refs, an expired cursor and epoch changes cause addressed resync.
Invalidations are queued before the browser advances its cursor. A new browser
load starts with fresh reads; sessionStorage does not restore entity data.

JWT checks recur during socket renewal. Changed access dependencies force a
fresh authorized read. A 401/403 reconciliation clears previously loaded query
data. Login, logout and a changed principal reset old subscriptions and cached
queries. Background refresh keeps mounted component state, focus and scroll position.
The transport does not save forms or drafts. Entity data stays in React Query;
a draft stays in its component's local state unless its owning feature saves it.

The lower-right status dot stays hidden during normal startup and healthy
operation. It appears yellow when the socket closes or updates arrive late.
After five seconds without a connection, including a stalled first attempt,
the dot turns red. Retries continue without restarting the five-second timer.
When live updates recover, the dot turns green for three seconds and disappears.
A new problem cancels the dismissal. Hover, focus or tap the dot to read the
status in the page language. Screen readers announce status changes. This
feature makes no AI provider requests.

## Legacy compatibility

`RevalidationMiddleware` broadcasts successful HTTP mutations as `slug:
"revalidation"`, with route, topics and timestamps. Private chat HTTP mutations skip this broadcast because their paths contain participant or message IDs.
Commit events notify authorized query refs and refresh older chat lists through collection topics such as `social.messages` and `social.actions`.
The database runtime also bridges direct service/CLI writes to collection topics using the generated
resource catalog. Existing legacy topic rules expand known aggregate
notifications for old bundles; the new dependency engine does not use that
map. Old clients retain their route/topic subscriptions. These
frames contain no record IDs from private dependency descriptors.

PostgreSQL generations determine API cache freshness. Dispatcher retry handles
Next tag invalidation before delivery. Route/topic frames remain a notification
fallback for browser subscriptions; they do not select another response cache.
Ordinary messages do not call router.refresh, reload or root-layout invalidation.

Handlers for POST-based reads set `READ_ONLY_OPERATION_CONTEXT_KEY`. Observer,
action logging and HTTP revalidation middleware use that classification to avoid
mutation effects after the read completes. Request validation, authorization and
the handler still run. Database write capture and committed-write delivery are
independent of this marker.

Read tracking and the committed-write bridge always run. HTTP response caching
is separately opt-in through `MIDDLEWARE_HTTP_CACHE=true`; disabling that cache
does not disable dependency capture, authorization or invalidation delivery.

## Next tag delivery

The dispatcher sends committed changes to Host through
`POST /api/revalidate`. The server-side transport deduplicates tags and sends
sequential batches of up to 128. The Host requires
`X-HOST-REVALIDATION-SECRET`, validates the payload and acknowledges after
expiring the tags. A failed request leaves the outbox batch pending for retry.

The same POST accepts a relative `path` and an optional `type` of `page` or
`layout`. The API seed, page-cache agent and maintenance reset use this
contract. Mutation middleware still sends browser notifications. Only the
dispatcher sends tag invalidation after ordinary writes.

Next delivery failure does not stop socket heartbeats or pumping previously
delivered events. Browsers can still check authoritative query versions while
the outbox catches up. Operator diagnostics include pending count, lag,
dispatch failures, retry time and `lastError`; the latter is not sent to browsers.
