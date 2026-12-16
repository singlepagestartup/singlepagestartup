---
issue_number: 375
issue_title: "Prevent consistency lease renewals from deadlocking"
start_date: 2026-12-16T13:43:45Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-375.md
status: complete
completed_date: 2026-12-16
---

# Implementation Progress: ISSUE-375 - Prevent consistency lease renewals from deadlocking

**Started**: 2026-12-16

**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-375.md`

## Phase Progress

### Phase 1: Lock order and expiry

- [x] Started: 2026-12-16T13:43:45Z
- [x] Completed: 2026-12-16T13:48:20Z
- [x] Automated verification: Passed. Mixed batches, generation changes, lock waits and boundary sizes.

**Notes**: The provider locks rows by ref and confirms actual writes. Added mixed-batch, size, expiry and generation checks in PostgreSQL.

### Phase 2: Transaction retries and diagnostics

- [x] Started: 2026-12-16T13:48:20Z
- [x] Completed: 2026-12-16T13:50:32Z
- [x] Automated verification: Passed. All four rollback, retry and exhaustion cases.

**Notes**: Only a PostgresError with code 40P01 retries the transaction. Four PostgreSQL scenarios check rollback, eligibility between attempts, recovery and the final diagnostic.

### Phase 3: Concurrency, transport compatibility and rollout

- [x] Started: 2026-12-16T13:50:32Z
- [x] Completed: 2026-12-16T13:55:35Z
- [x] Automated verification: Passed. Concurrency, HTTP, WebSocket and client behavior. See the additional audit findings below.

**Notes**: Added a lock-chain case, 50 concurrent pairs, WebSocket heartbeat and HTTP checks with the real renewal and error-handling paths. Production verification remains open.

## Incident Log

Read this section and the [process log](../../processes/singlepagestartup/ISSUE-375.md) before debugging. Use local Bun and Node 24.22.3. Keep the project's configured database.

<!-- incident-count: 4 -->

### Incident 1 — Chromium blocked the local WebSocket handshake

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Both tabs tracked two queries, but the socket closed with code 1006 before receiving any frames.
- **Root Cause**: Chromium blocked local network access from a document supplied by request interception.
- **Fix**: Loaded a document directly from the local API. Both sockets then received a ready frame.
- **Preventive Action**: Use a real local document for the browser harness and distinguish an upgrade failure from a failed heartbeat.
- **References**: `libs/middlewares/src/lib/consistency/index.ts`, `libs/shared/backend/api/src/lib/mutation-effects/consistency.ts`.

### Incident 2 — A JSON string could abort the whole renewal batch

- **Phase**: Implement
- **Occurrences**: 2
- **Symptom**: The standalone browser setup received an immediate resync for both leases. The nine new PostgreSQL cases failed the first run. The mixed batch saw stale registrations and the SQL update reported 22023 for non-object dependencies.
- **Root Cause**: Before Drizzle initializes the shared client, Postgres.js serializes parameters inferred as jsonb. It encoded a string produced by JSON.stringify a second time. An existing malformed registration could now abort the batch when jsonb_each ran.
- **Fix**: Pass serialized registration fields through text before casting to jsonb. Repair fields of the wrong shape when the same fingerprint is registered again. Treat a non-object dependency map as stale and avoid evaluating jsonb_each for that row.
- **Preventive Action**: Check registration through the provider subpath and through the application with Drizzle. Include a malformed neighbor beside a healthy lease and verify recovery on reread.
- **References**: `libs/providers/db/src/lib/consistency/index.ts`, `apps/api/specs/integration/consistency.integration.spec.ts`, `libs/shared/backend/database/config/src/lib/postgres.ts`.

### Incident 3 — The additional SQL read audit returned existing findings

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The audit exited with code 1 and reported 148 reads across 37 business module files.
- **Root Cause**: The script checks for trackRepositoryRead in the function that owns each raw read. The same 148 calls were reported by the base revision. It does not scan the provider or tests changed for #375.
- **Fix**: Compared the working tree with c727687984 using the same audit and 3,226 input files. Left unrelated business modules unchanged.
- **Preventive Action**: Compare the call sites with the base revision before attributing a repository-wide audit result to a provider change.
- **References**: `tools/dev/audit-consistency-reads.mjs`, `libs/modules/`.

### Incident 4 — A standalone API bundle tried to resolve an optional Edge dependency

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Bun.build without a runtime definition could not resolve @opentelemetry/api. The normal API server started successfully.
- **Root Cause**: The bundler followed the Edge branch of the Next.js tracer, which references an optional peer. The same failure occurred at c727687984.
- **Fix**: Selected the Node.js branch with a build-time NEXT_RUNTIME definition. The in-memory bundle passed on the base, the isolated #375 change and the working tree. No packages changed.
- **Preventive Action**: Check the API with its normal Bun entry point. For an additional bundle check, select the Node.js branch of the imported Next.js code.
- **References**: `apps/api/server.ts`, `apps/api/package.json`, `node_modules/next/dist/server/lib/trace/tracer.js`.

## Verification evidence

The checked implementation is `a14062ce39`, based on `c727687984`. The branch excludes the unrelated PayKeeper and checkout edits and the GitHub triage notes. The review compared the staged tree, committed patch and PR patch. No schema, business module, Startup extension, SDK or public response shape changed.

### Automated checks

The test runner used Node 24.22.3, Bun 1.4.4 and Jest with `--experimental-vm-modules` and `--runInBand`. Counts below exclude repeated runs and the targeted renewal subset.

| Scope                             |  Passed | Evidence                                                                                   |
| --------------------------------- | ------: | ------------------------------------------------------------------------------------------ |
| API Consistency integration       |      11 | Nine renewal cases and two existing cases on PostgreSQL 17.10                              |
| Shared backend API                |     209 | One additional disabled order-by test has a commented-out body                             |
| Middleware                        |     128 | Validation, normal response, standard HTTP 500, diagnostics access                         |
| Frontend client API               |      78 | Cache reconciliation and client behavior                                                   |
| API and Host                      |     266 | 15 API and 251 Host tests                                                                  |
| Database configuration and logger |      11 | Configuration suite and error-record test                                                  |
| Revalidation transport            |       1 | Two TCP clients saw updated data, both sockets closed and Redis reported zero fixture keys |
| **Total**                         | **704** | **One pre-existing skip**                                                                  |

- The [plan's checks](../../plans/singlepagestartup/ISSUE-375.md#команды-проверки) passed. The runner invoked package Jest configurations directly with the Nx VM option. It also checked the four edited TypeScript files with the compiler API, ESLint and Prettier. Provider type checking and `node tools/agents/code-placement.mjs` passed.
- A sequential scan and an index scan formed a wait chain. An independent batch for the same caller completed before release. The controlled pair and 50 other pairs returned the expected deadlines without `40P01` on any attempt. The database deadlock count stayed at 11. The test runner removed the new fixture rows and schemas and left the pre-existing fixture keys untouched.
- The API ran with `bun server.ts`. An in-memory `Bun.build` of that entry point passed with `process.env.NEXT_RUNTIME` defined as `"nodejs"`. The unconfigured bundle fails on an optional Edge import on the base as well. See the incident log for the separate SQL audit, which still reports the same 148 findings as the base.

### Browser and diagnostic checks

- Two Chromium tabs loaded `/ru` on the local Host. Both returned HTTP 200 and received WebSocket heartbeats. No page errors or HTTP 5xx responses were observed.
- In a separate controlled run, two tabs used the real React Query consistency client, the running API and a shared test registration plus one unique registration per tab. Both received matching lease deadlines. After socket closure, the test expired only the shared registry entry. Each HTTP check triggered one reread for the expired result and zero for the live result. Both sockets reconnected. The test removed all three registrations and stopped its servers.
- A separate database probe observed the lock wait and confirmed that only the live row received the returned expiry. After three injected `40P01` errors the log contained one `consistency.renew.exhausted` event with only `event`, `occurredAt`, `code` and `attempts`. The previous deadline remained in the database.

### Local timing

The comparison used the same PostgreSQL fixture and two concurrent calls. Each cell gives median / p95 in milliseconds. Each per-call sample contains 60 calls after warm-up, alternating the base and candidate. The separate lock probe sampled `pg_locks.waitstart` until a deliberate hold reached at least 15 ms. It reports the observed wait before release over 15 trials. Zero means no wait on the held row was observed. The probe does not estimate normal production contention.

| Refs | Batches     | Call before | Call after | Held-row wait before | Held-row wait after |
| ---: | ----------- | ----------- | ---------- | -------------------- | ------------------- |
|    1 | Overlapping | 0.9 / 1.1   | 1.4 / 1.7  | 15.9 / 16.8          | 16.1 / 16.7         |
|    1 | Independent | 0.8 / 0.9   | 1.0 / 2.9  | 0 / 0                | 0 / 0               |
|    5 | Overlapping | 0.8 / 1.0   | 1.3 / 1.5  | 16.3 / 16.7          | 15.5 / 16.6         |
|    5 | Independent | 0.8 / 1.2   | 1.0 / 1.2  | 0 / 0                | 0 / 0               |
|  100 | Overlapping | 1.8 / 2.1   | 2.2 / 3.8  | 15.7 / 18.7          | 15.5 / 16.7         |
|  100 | Independent | 2.1 / 2.6   | 2.8 / 4.7  | 0 / 0                | 0 / 0               |

### Release verification still open

After every API replica has been replaced, record the version, UTC interval, renewal traffic and log coverage for 24 hours. Count deadlocks involving `sps_consistency.query`, exhaustion events and changes in `clientFailures`. Require zero matching deadlocks. An incomplete interval or absent traffic cannot establish success. The plan's manual checkboxes remain open for operator confirmation.

## Summary

### Changes Made

- Ordered lease locks by ref. Rechecked expiry and dependency versions after waiting and reported the committed rows.
- Limited deadlock retries to the renewal transaction and added a diagnostic on exhaustion.
- Extended the approved scope to handle JSON encoding in standalone registrations after both the browser and PostgreSQL checks reproduced the failure.
- Added regression coverage for PostgreSQL, WebSocket and HTTP.

### Pull Request

- [x] PR created: [#522](https://github.com/singlepagestartup/singlepagestartup/pull/522)
- [x] PR number: 522. [Submitted for Code Review](https://github.com/singlepagestartup/singlepagestartup/issues/375#issuecomment-7773461860).

### Final Status

- [x] All three implementation phases completed
- [x] All automated checks in the approved plan passed
- [ ] Issue marked as Done. The issue is in Code Review. The release audit is pending.

---

**Last updated**: 2026-12-16T14:09:31Z
