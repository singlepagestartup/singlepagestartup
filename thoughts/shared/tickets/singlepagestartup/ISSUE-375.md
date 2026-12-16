# Issue #375: Prevent consistency lease renewals from deadlocking

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/375
- Status at intake: Research Needed
- Created: 2026-10-21T21:14:28Z
- Labels: size:medium

## Problem to solve

Concurrent consistency heartbeats can deadlock while renewing overlapping query
capabilities. PostgreSQL aborts one renewal transaction, so an otherwise valid
subscription temporarily misses its lease heartbeat and depends on a later
retry. The failure occurred in production even though every Swarm service
remained healthy and the API emitted no HTTP 5xx response.

The 24-hour production audit found one deadlock in `postgres_postgres` at
2026-10-21T14:05:23.027749281Z. PostgreSQL identified both participants as
`UPDATE` statements against `sps_consistency.query`, with each transaction
waiting for a `ShareLock` held by the other.

## Key details

- Type: bug
- Priority: medium
- Size: medium
- Affected services: `api_api`, `postgres_postgres`
- Window: 2026-10-20T21:07:36.633857644Z through 2026-10-21T21:07:05.615242824Z
- Count: one deadlock event

## Sanitized Evidence

```text
ERROR: deadlock detected
DETAIL: two transactions each wait for a ShareLock held by the other
CONTEXT: while updating a tuple in relation "query"
STATEMENT: UPDATE sps_consistency.query ...
```

Production image:
`0.0.319@sha256:83fb02d8817fc7a38a93d1766abc82a13111dd8b9f26c6b459e38b3edd0aa429`.
Tag `0.0.319` maps to commit
`18dc612193f693647a0d38121109537b0b6b4139`.

## Root Cause

`libs/shared/backend/api/src/lib/mutation-effects/consistency.ts:224-229`
pumps connected clients concurrently with `Promise.allSettled`. Every client
whose 15-second heartbeat is due calls `store.renew()` at
`libs/shared/backend/api/src/lib/mutation-effects/consistency.ts:157-167`.

`libs/providers/db/src/lib/consistency/index.ts:146-152` renews all unchanged
refs in one multi-row `UPDATE ... WHERE ref=ANY(...)`. It neither acquires the
target rows in a deterministic order nor retries SQLSTATE `40P01`. This is the
repository's only `UPDATE sps_consistency.query` statement, and PostgreSQL
recorded it for both deadlock participants. The implementation was introduced
by commit `c0ac614e8bc3232fb28887a5e4e9a2d579507959`.

`libs/providers/db/src/lib/drizzle/schema.ts:58-82` defines `ref` as the primary
key, so the transaction has a stable key for ordered locking.

Open and closed issues were searched for `sps_consistency`, query renewal,
`ShareLock`, and deadlock signatures. No issue tracks this failure.

## Observed and Expected Behavior

Observed: two heartbeat renewals update overlapping query capabilities at the
same time, acquire row locks in different orders, and form a deadlock.
PostgreSQL aborts one statement.

Expected: overlapping renewal batches serialize on a deterministic row order
or safely retry a detected deadlock, so every valid heartbeat either completes
or returns a controlled, observable failure without relying on the next lease
cycle.

## Impact

One production renewal transaction was aborted. The runtime counts the rejected
client pump and tries again on a later heartbeat, which limits the immediate
impact, but repeated contention can shorten effective lease headroom and weaken
the realtime consistency path. The error is visible only in PostgreSQL logs;
there was no corresponding API 5xx response.

## Reproduction Conditions

1. Register at least two live query capabilities for the same authorization scope.
2. Open two clients whose subscription ref sets overlap and whose heartbeat is due in the same runtime tick.
3. Supply the overlapping refs in different orders, then run both renewals concurrently.
4. Repeat under contention until PostgreSQL reports SQLSTATE `40P01` for the multi-row update.

Use disposable PostgreSQL data. Production payloads and credentials are not
required.

## Implementation notes (proposed fix)

- Acquire the target query rows in deterministic `ref` order inside one narrow
  transaction before updating them. Sorting the input array alone does not
  control PostgreSQL's update or lock order.
- Add a bounded retry for SQLSTATE `40P01` around the database-only renewal
  transaction. Do not retry authorization checks or external side effects.
- Preserve the auth and expiry predicates, the five-minute lease, the two-minute
  retention extension, and concurrency for non-overlapping clients.

Alternatives are sorted one-row updates or an advisory lock per authorization
scope. Per-row statements add round trips; broad advisory locks reduce
concurrency and require a collision-safe key design. Global runtime
serialization is not acceptable because it creates head-of-line blocking.

The main risk is holding locks longer than necessary on the heartbeat path.
Keep the transaction narrow and measure concurrent renewals.

## Acceptance Criteria

- [ ] Concurrent renewals of overlapping multi-ref subscriptions complete without PostgreSQL deadlocks.
- [ ] Target rows are locked in a documented deterministic order before mutation.
- [ ] SQLSTATE `40P01` receives a bounded database-only retry with observable exhaustion behavior.
- [ ] Authorization and expiry predicates remain unchanged, and changed or expired refs are not renewed.
- [ ] Non-overlapping renewal batches can still execute concurrently.
- [ ] The WebSocket and HTTP consistency check paths retain their current response contracts.
- [ ] A post-deploy 24-hour audit contains no matching `sps_consistency.query` deadlock signature.

## Test Plan

- Add a PostgreSQL integration test with repeated inverse-order overlapping
  renewals and assert that every eligible ref receives the new expiry.
- Force or simulate one SQLSTATE `40P01` response and verify the retry limit and
  final error reporting.
- Cover changed, expired, unauthorized, empty, and non-overlapping ref sets.
- Run the existing consistency integration suite and affected API and database
  provider tests.
- Monitor the disposable PostgreSQL instance during the contention test and
  confirm that it reports no deadlock.

Evidence is sanitized; no request payloads, credentials, host identifiers,
personal data, or complete raw log lines are included.

## References

- [Production revision](https://github.com/singlepagestartup/singlepagestartup/commit/18dc612193f693647a0d38121109537b0b6b4139)
- [Original implementation](https://github.com/singlepagestartup/singlepagestartup/commit/c0ac614e8bc3232fb28887a5e4e9a2d579507959)

## Comments

No comments at intake.
