---
issue_number: 375
issue_title: "Prevent consistency lease renewals from deadlocking"
repository: singlepagestartup
created_at: 2026-12-16T12:48:56Z
last_updated: 2026-12-16T14:09:31Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-375 - Prevent consistency lease renewals from deadlocking

## Purpose

Record the evidence, review checkpoints and verification limits for #375.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge.

## Phase Notes

### Create

- Summary: The existing [issue](https://github.com/singlepagestartup/singlepagestartup/issues/375) records one production deadlock on 0.0.319.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-375.md`
- Notes: The issue had no comments at intake.

### Research

- Summary: Reproduced `40P01` on PostgreSQL 17.10 with sorted inputs and different scan plans. The ordered-lock control completed both conflicting calls and preserved progress on disjoint rows. A separate expiry race returned an unmodified ref as renewed.
- Outputs: [Research](../../research/singlepagestartup/ISSUE-375.md), [issue comment](https://github.com/singlepagestartup/singlepagestartup/issues/375#issuecomment-7771424564).
- Notes: Three read-only researchers used GPT-6.2 Sol with xhigh reasoning for storage, transports and test coverage. The orchestrator verified the tagged revision, ran the isolated experiments and checked cleanup. All 33 targeted Jest tests passed. The full integration suite and 24-hour post-deploy audit were outside this research run. GitHub Project status verified as `Research in Review`.

### Plan

- Summary: Research and the three-phase outline were approved. The plan covers ordered locking, actual renewal results, expiry during waits, two retries at most for `40P01`, diagnostics and transport verification.
- Outputs: `thoughts/shared/plans/singlepagestartup/ISSUE-375.md` and [plan review comment](https://github.com/singlepagestartup/singlepagestartup/issues/375#issuecomment-7772406043).
- Notes: Verified Ready for Plan and Plan in Progress. PostgreSQL 17.10 confirmed the expiry boundary below. The provider type check, ESLint on the four target TypeScript files, code placement, plan formatting and local link checks passed on the unchanged application. Implementation and release checks remain pending.

### Implement

- Summary: The owner approved the plan, commit and review handoff. The provider locks subscriptions in ref order, confirms committed renewals and retries deadlocks twice at most. A failing integration check led to a registration JSON fix for callers that use the provider before Drizzle initializes.
- Outputs: [PR #522](https://github.com/singlepagestartup/singlepagestartup/pull/522), [verification and timings](../../handoffs/singlepagestartup/ISSUE-375-progress.md#verification-evidence), [issue comment](https://github.com/singlepagestartup/singlepagestartup/issues/375#issuecomment-7773461860).
- Notes: Verified Ready for Dev, In Dev and Code Review. The final scope passed 704 tests with one existing skip. Browser checks confirmed two heartbeats, HTTP fallback and reconnection. No additional SQL audit findings appeared. The default standalone bundle check failed on the base as well. The Node.js bundle and normal API startup passed. The PR remains open. The 24-hour audit starts after every API replica has been updated.

## Incident Log

<!-- incident-count: 8 -->

### Incident 1 — The process log lost the ticket path

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The creation output was blank and Bash reported a missing file.
- **Root Cause**: An unquoted heredoc evaluated a Markdown code span as a shell command before the ticket existed.
- **Fix**: Restored the ticket path literally and checked all local document links.
- **Preventive Action**: Use a quoted heredoc or a patch for Markdown. Use the issue comment helper with stdin.
- **References**: `.claude/helpers/gh_issue_comment.sh`, `thoughts/shared/tickets/singlepagestartup/ISSUE-375.md`.

### Incident 2 — Direct runtime and test commands failed before execution

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The root Bun evaluation missed SPS aliases, global Bun failed to load Undici, and plain Jest could not load ESM packages.
- **Root Cause**: The shell selected Bun 1.3.6 and Node 24.11.0. The direct commands lacked the API TypeScript configuration or the Nx VM modules flag.
- **Fix**: Ran Bun 1.4.4 from the checkout in `apps/api` with its configured environment. Ran Jest on Node 24.22.3 with `--experimental-vm-modules`.
- **Preventive Action**: Check the resolved binaries before running standalone probes and preserve the owning target's options.
- **References**: `package.json`, `nx.json:69–83`, `apps/api/specs/integration/consistency.integration.spec.ts:212–230`.

### Incident 3 — Reversing the input did not reproduce the deadlock

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: All 50 inverse-order pairs completed with default planner settings.
- **Root Cause**: The order of an array passed to `ANY` does not specify the row scan order.
- **Fix**: Used transaction-local planner settings and a third connection holding two intermediate rows. Confirmed the blocking relationships before releasing the rows. The current write returned `40P01` on one connection. The control acquired the common keys in the same order and both calls completed.
- **Preventive Action**: Record the scan plans and waiting relationships alongside the final row values. Count database errors separately from successful calls.
- **References**: [Database experiment](../../research/singlepagestartup/ISSUE-375.md#воспроизведение-на-postgresql), `libs/providers/db/src/lib/consistency/index.ts:158–170`.

### Incident 4 — A lease can expire while the transaction waits for a row lock

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Both fixture rows were live at transaction start. After a confirmed lock wait, one row was expired at the next statement's start while `now()` still classified it as live.
- **Root Cause**: PostgreSQL fixes `now()` at transaction start. Adding an ordered lock step moves the start of the transaction ahead of the wait.
- **Fix**: The approved scope includes the expiry race. The plan checks time and versions at the write after locking and derives `renewedRefs` from the committed updates. The test schema was removed.
- **Preventive Action**: Test expiry during a verified wait separately from expiry before the call. Compare returned refs with the stored deadlines.
- **References**: [Phase 1](../../plans/singlepagestartup/ISSUE-375.md#phase-1-порядок-блокировки-и-срок-подписки), [PostgreSQL 17 timestamps](https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT).

### Incident 5 — Chromium blocked the local WebSocket handshake

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Both tabs tracked two queries, but the socket closed with code 1006 before receiving any frames.
- **Root Cause**: Chromium blocked local network access from a document supplied by request interception.
- **Fix**: Loaded a document directly from the local API. Both sockets then received a ready frame.
- **Preventive Action**: Use a real local document for the browser harness and distinguish an upgrade failure from a failed heartbeat.
- **References**: `libs/middlewares/src/lib/consistency/index.ts`, `libs/shared/backend/api/src/lib/mutation-effects/consistency.ts`.

### Incident 6 — A JSON string could abort the whole renewal batch

- **Phase**: Implement
- **Occurrences**: 2
- **Symptom**: The standalone browser setup received an immediate resync for both leases. The nine new PostgreSQL cases failed the first run. The mixed batch saw stale registrations and the SQL update reported 22023 for non-object dependencies.
- **Root Cause**: Before Drizzle initializes the shared client, Postgres.js serializes parameters inferred as jsonb. It encoded a string produced by JSON.stringify a second time. An existing malformed registration could now abort the batch when jsonb_each ran.
- **Fix**: Pass serialized registration fields through text before casting to jsonb. Repair fields of the wrong shape when the same fingerprint is registered again. Treat a non-object dependency map as stale and avoid evaluating jsonb_each for that row.
- **Preventive Action**: Check registration through the provider subpath and through the application with Drizzle. Include a malformed neighbor beside a healthy lease and verify recovery on reread.
- **References**: `libs/providers/db/src/lib/consistency/index.ts`, `apps/api/specs/integration/consistency.integration.spec.ts`, `libs/shared/backend/database/config/src/lib/postgres.ts`.

### Incident 7 — The additional SQL read audit returned existing findings

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The audit exited with code 1 and reported 148 reads across 37 business module files.
- **Root Cause**: The script checks for trackRepositoryRead in the function that owns each raw read. The same 148 calls were reported by the base revision. It does not scan the provider or tests changed for #375.
- **Fix**: Compared the working tree with c727687984 using the same audit and 3,226 input files. Left unrelated business modules unchanged.
- **Preventive Action**: Compare the call sites with the base revision before attributing a repository-wide audit result to a provider change.
- **References**: `tools/dev/audit-consistency-reads.mjs`, `libs/modules/`.

### Incident 8 — A standalone API bundle tried to resolve an optional Edge dependency

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Bun.build without a runtime definition could not resolve @opentelemetry/api. The normal API server started successfully.
- **Root Cause**: The bundler followed the Edge branch of the Next.js tracer, which references an optional peer. The same failure occurred at c727687984.
- **Fix**: Selected the Node.js branch with a build-time NEXT_RUNTIME definition. The in-memory bundle passed on the base, the isolated #375 change and the working tree. No packages changed.
- **Preventive Action**: Check the API with its normal Bun entry point. For an additional bundle check, select the Node.js branch of the imported Next.js code.
- **References**: `apps/api/server.ts`, `apps/api/package.json`, `node_modules/next/dist/server/lib/trace/tracer.js`.

## Reusable Learnings

- A real deadlock increments the development database's cumulative counter even when the test tables are later dropped. This run observed a change from 10 to 11. Do not reset shared statistics. Correlate any delta with the error from the test connection.
- A separate fixture schema in the connected database permits multi-connection checks without operating on the application's own registry, dispatch queue or delivery journal. Verify schema removal after the pool finishes its work.
