## Summary

Two tabs renewing overlapping subscriptions could deadlock or receive confirmation for a lease that expired while waiting. The API now locks registrations in a consistent order and reports only renewals committed by PostgreSQL.

Refs #375.

## Changes

- Lock the caller's active registrations by ascending `ref`. Check expiry and dependency versions in the write statement after the wait. Preserve request order and duplicates in both response arrays.
- Retry only the renewal transaction on PostgreSQL `40P01`, up to two retries. Log one `consistency.renew.exhausted` event before propagating the final error.
- Keep registration JSON consistent with and without Drizzle. A malformed dependency map now sends that ref for a reread without blocking the rest of the batch. Registering the same fingerprint repairs fields of the wrong JSON type.
- Cover independent progress, rollback, expiry, generation changes, WebSocket heartbeats and the HTTP error path.
- Disable Next.js usage telemetry for Host development, builds and server startup. Keep OpenTelemetry and the application's diagnostics unchanged.

## Verification

- [x] PostgreSQL 17.10 integration suite, 11 passing tests. Two different scan plans and 50 additional overlapping pairs produced zero deadlocks before retries. Independent leases renewed while both other transactions waited.
- [x] Five Jest suites by package and app, 681 passing tests. One pre-existing order-by test is disabled. Another 12 tests passed for database configuration, error logging and TCP/WebSocket delivery with Redis.
- [x] Two Chromium tabs loaded the Host, received heartbeats and reported no page errors or HTTP 5xx responses. A controlled two-tab check with the real client and API verified HTTP fallback, one reread per expired result, committed deadlines and WebSocket reconnection.
- [x] Provider type check, diagnostics for all four changed TypeScript files, ESLint, placement and formatting. The API started normally with Bun. The in-memory bundle passed with the Node.js branch of Next.js selected.
- [x] Four Host launcher tests and a fresh `npm run host:build` passed. Next.js reported usage telemetry disabled for all three launcher modes and both Host environment files. The running development and production servers each returned HTTP 200 on `/ru` and confirmed telemetry was disabled.
- [ ] The repository-wide SQL read audit returned the same 148 findings in 37 files on the base and working tree. None are in this change.
- [ ] After all API replicas are updated, verify 24 hours of renewal traffic and complete PostgreSQL and API logs. Expect zero deadlocks involving `sps_consistency.query`. Check exhaustion events and `clientFailures` separately.

## Downstream migration

No child changes are required. The shared provider keeps the database schema, API payloads and Startup extension points. Projects inherit the Host telemetry opt-out through the launcher and Host environment files. Deploy the updated API to every replica and verify concurrent renewals in two tabs.

## Notes

For 100 overlapping refs, local per-call median / p95 went from 1.8 / 2.1 ms to 2.2 / 3.8 ms. These are development measurements.

The API normally runs with `bun server.ts` and `NEXT_RUNTIME` unset. A separate standalone Bun bundle check followed a Next.js Edge import of the optional OpenTelemetry package on both the base and candidate. Defining `process.env.NEXT_RUNTIME` as JavaScript `undefined` for that check excluded the Host cache path and passed. No API runtime setting changed.

Rollback restores the previous API image and its original deadlock risk. No data migration is needed.
