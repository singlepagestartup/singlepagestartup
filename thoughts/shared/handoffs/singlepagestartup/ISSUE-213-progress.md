---
issue_number: 213
issue_title: "Make cross-module operations concurrency-safe and idempotent"
start_date: 2026-12-16T23:42:40Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-213.md
status: in_progress
---

# Implementation Progress: ISSUE-213 - Make cross-module operations concurrency-safe and idempotent

**Started**: 2026-12-16
**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-213.md`

## Phase Progress

### Phase 1: Purchase and payment recovery

- [x] Started: 2026-12-16T23:42:40Z
- [ ] Completed: awaiting operator acceptance
- [x] Automated verification: behavioral tests passed for purchase, payment recovery, provider confirmation, inventory and the two-store Startup fixture.

**Notes**: The checkout form, SDKs and Agent pass a stable request ID. Subject records the retry in a private Action with the cart and its owner. Billing retains the payment and dispatch outcome. Broadcast queues document and notification delivery. Unknown payment outcomes require reconciliation.

### Phase 2: Telegram, Social and background work

- [x] Started: 2026-12-16T23:48:01Z
- [ ] Completed: awaiting operator acceptance
- [x] Automated verification: behavioral tests passed for Telegram input, Social placement, notifications, audio and worker recovery.

**Notes**: The native update is scoped by bot and update number. A topic claim precedes the provider call. The Social message uses chat, thread, author and source identity. Notification and audio completion use conditional writes. A scheduled job retains its identity when a new worker takes over.

### Phase 3: CRM, file versions, avatars and Knowledge

- [x] Started: 2026-12-16T23:52:17Z
- [ ] Completed: awaiting operator acceptance
- [x] Automated verification: behavioral tests passed for CRM replay, file versions, avatar conflicts and Knowledge publication.

**Notes**: Only the current Subject submits a form. The internal CRM Form service saves the Request and its relation. File writes use separate versions and a durable cleanup job. Avatar changes recheck the profile after upload. Knowledge Source uses a private indexing attempt and revalidates the input before publishing.

### Phase 4: Compatibility and acceptance

- [x] Started: 2026-12-16T23:58:57Z
- [ ] Completed: awaiting operator acceptance
- [x] Automated verification: behavioral tests passed for the 39 scenario checks. See the separate repository checks below.

**Notes**: The operator approved all four phases in chat. The operator requested a pull request against `main` for review. The migration and Consistency coverage check passed on the connected development database. Both inherited and overridden Startup behavior were tested using different store configurations.

## Verification runs

- The final scenario run passed all 39 checks in 17 suites. Issue #213 covered six checks, #258 one, #418 fifteen and #448 seventeen. Host ran on port 3000 with two API processes on ports 4000 and 4001. All three stopped after the run.
- The scoped unit run passed 4,939 tests outside Billing. Analytics and Startup had no unit suites. Billing passed all 82 on a separate rerun after restoring the provider ID expectation. The observer middleware passed 13 tests and the Telegram adapter passed 48. These runs cover 5,082 passing unit tests without counting retries.
- The scoped integration run reported four failed tests in RBAC and API. All four passed on dedicated reruns after the fixture fixes. In the final run of all 28 changed integration suites, all 282 tests passed without forcing Jest to exit. Six unrelated API cases were disabled by their database environment flags for page search and the Social profile to article relation.
- The final database check returned the initial 12 orders in the connected development database. No new orders, payment transactions or matching scenario fixtures remained in the checked interval.
- After moving the middleware and rendering tests, 125 checks across ten affected Jest suites passed. All ten dependency checker tests passed, including the direct middleware cycle and an indirect cycle through Host. These reruns overlap the earlier counts.

### Purchase recovery after review

- Action migration `0010` reserves open-ended expiry for internal operations. The Order schema and migration history match `main`. The operator confirmed that no intermediate build was deployed.
- After removing the intermediate checkout format, 147 unit tests and 103 integration tests passed. The API build, TypeScript, ESLint and Order migration checks passed. Drizzle found no schema changes. The development database kept all 12 Orders and 278 Payment Intents. The local API and Host processed the test events. Consistency reported 212 of 212 resources covered and zero lag.
- The scheduled Subject check retires up to 100 purchases per run. Completed purchases and cancellations have a 30-day retry window. Inactive attempts with no unresolved payment expire after 30 days. Cleanup skips locked rows and deletes up to 500 expired Actions. Global delivery checks remove completed receipt and notification jobs after seven days.
- 224 unit tests and 116 integration tests passed. All six #213 scenarios and the three #418 order fulfillment scenarios passed on two API processes. The API bundle, ESLint, TypeScript including declarations for 54 files and the placement check passed. Consistency covered 212 of 212 resources with no lag. The project graph had 46 nodes and no cycles. The same five module findings and 145 SQL read findings remain.
- Two Chromium tabs used a local test page with the running API processes on ports 4000 and 4001. After dropping the first successful response, a double click and a second-tab retry returned the same invoice three times. Changing quantity returned 409. With the Host renderer returning 503, both tasks stayed pending. After restoring Host and advancing only the fixture leases, two Subject checks completed both jobs and produced one private receipt.
- Verification restored the baseline of 12 Orders, 278 Payment Intents and no Actions or Subject–Action links. No fixture delivery tasks or test channel remained. Host and both API processes stopped. The real payment provider was not contacted.

### CRM after review

- General forms use the admin role and linked Identities. Store forms retain their store team. The HTTP integration test exercised actual Notification, template and Topic links and Broadcast delivery jobs in PostgreSQL. It triggered a database error after enqueueing email and verified that the Request, form association and Telegram jobs survived. The same submission ID returned the saved receipt without further jobs.
- The six focused Jest suites passed 76 tests. Both Host generators returned HTTP 200 with the answer and Subject ID on a local server. No external messages were sent. The API build, TypeScript and ESLint for eight files passed. Consistency covered 212 resources with zero lag after dispatch.
- The previous direct Form route and SDK method have been removed. The browser already uses the Subject SDK. The active access token must identify the Subject in the path. Guests use the JWT from session initialization.
- All 108 tests in 13 suites passed, including the CRM form rendering and field mapping tests. The integration test covers the guest permission, a second Subject with an identity, author spoofing, a missing or mismatched JWT, a changed payload and duplicate notifications. The controller test rejects a revoked token even with an operator key.
- Two Chromium tabs submitted the same values through two local API processes. The response IDs matched. A later retry returned that ID, changed values returned 409 and another guest received a separate ID. Both rows belonged to the correct Subjects. The browser used a test form and the real APIs with notification delivery stubbed. All test rows were removed.
- TypeScript and ESLint passed for the seven affected sources. Bun built the API. OpenAPI bundling still fails on filename case. Comparing 477 YAML files with the previous revision found the same 200 case mismatches and no new broken references.

### Retry audit across the pull request

- The focused run passed 229 unit tests and 140 integration tests. These totals overlap earlier runs. Bun built the API. TypeScript, ESLint and Prettier passed on 65 files.
- Nine #213 scenarios and one #258 scenario passed against Host and two API processes. The [Knowledge scenarios](../../../../apps/api/specs/scenario/singlepagestartup/issue-213/knowledge-retry.scenario.spec.ts) used a loopback embedding provider. The second API retried after HTTP 401 and 429. After a lost response it returned 503 without another provider call.
- A PostgreSQL rollback after embedding had left the attempt running. The regression test now verifies that another worker can publish the same revision. An acknowledged provider call may incur a second charge if publication rolls back. When only the database acknowledgement is lost, ordinary indexing skips the committed revision.
- CRM resumes failed scheduling per Subject and template. An operator can return an unexpired Notification from error to new after three confirmed failures. The queue retains successful parts and keeps uncertain sends blocked.
- The checkout test timed out during concurrent verification. Both sequential reruns and the final scenario run passed. Provider credentials and destinations were synthetic or disabled. These runs did not exercise live delivery.

### Repository checks

- The first published commit passed 143 tests across 14 Jest suites, 10 dependency tests and 12 Admin relation checks. These focused reruns overlap the earlier counts.
- Bun built API and Telegram with `NODE_PATH="$PWD/node_modules/next/dist/compiled"` exported at the workspace root. Without that setting the bundler could not resolve the optional `@opentelemetry/api` package supplied with Next.js.
- After exporting the three interfaces in incident 23, `npm run host:build` passed type checking and generated all eight static pages. All 52 tests in four Order, cart and Knowledge suites passed. API and Telegram built again with the same environment. The API bundle matched the previous output byte for byte.

- TypeScript reported zero diagnostics in 225 changed source files using the workspace source paths. ESLint passed on the same files. Code placement and `git diff --check` passed.
- The project graph has 46 projects and no cycles. The RBAC build now starts and reaches the four independent compilation failures in incident 22. The project-wide lint run reported eight duplicate imports in seven untouched files in Ecommerce and RBAC.
- The module checker found the same five imports at the same locations as `37c2efd385`. The consistency read inventory reported 145 findings on each revision. The comparison used the repository audit on the original and current contents of the affected files, including deleted and new paths. No new finding appeared on an edited line. These checks still exit with a failure status.

## Acceptance evidence

- The two API processes share the development database and Redis. Checkout, payment and AI tests used local or simulated providers. See incident 15 for the separate Telegram error reporter. The purchase scenario settled a free order. The separate positive-amount test delivered two simultaneous dummy webhooks and a replay for 127.35, verified one payment posting and checked its currency. Cart update and deletion competed across the two processes. The state and code tests exercised the OAuth state consumption operation and the HTTP code exchange respectively.
- In the running Host at `/ru/ecommerce`, a double click added one line at ₽0.01. Two tabs showed that line. A double click on remove in the second tab cleared both carts and the first tab's confirmation without reload. No payment was submitted.
- In the browser, a disposable local page sent one Telegram-originated event to both API instances using the RBAC route. Both returned HTTP 200 and Social Message `59c2bb88-22a6-48a5-b744-0f0454c9e7a5`. The chat, thread and author had one link each. A changed body with the same event returned 409. A new event with the same text created `0272e3f4-3297-4e7e-a0e8-2c308abff4fc` and both messages had their own three links. The temporary records were removed.
- The development Telegram bot had no webhook for this checkout. Admin opened at sign-in. No production settings, messaging destinations or credentials were changed. Authenticated group commands, button and voice delivery, Admin inspection, and a real provider interruption remain manual.

## Open acceptance checks

- Reconnect after losing the payment response in an authenticated test shop. Compare the order history, amount, receipt, access and provider log, then make an independent purchase with a fresh request ID.
- Use an isolated Telegram group with a development webhook. Test `/help` in and outside a topic, Help, a voice message and two distinct identical messages. Match each Telegram update to its Social and Notification records and count delivered replies.
- In an authenticated Admin session, review a replayed CRM request and its delivery, compete two avatar updates, download the surviving attachment and confirm that the previous Knowledge search result remains available after an analyzer failure.
- Review downstream overrides before deploying. Tests use two store configurations in this checkout. Other installations were untouched.

## Incident Log

Read this section and the [process log](../../processes/singlepagestartup/ISSUE-213.md) before debugging. Use Node 24.22.3 and Jest VM modules. The process log records five existing dependency violations in incident 6.

<!-- incident-count: 27 -->

### Incident 1 — System Bun could not load the database client

- **Stage**: Phase 1
- **Occurrences**: 1
- **Symptom**: The role preflight stopped during the undici import, before the migration started.
- **Root Cause**: Bun 1.3.6 lacks worker_threads.markAsUncloneable required by undici 8.12.4.
- **Fix**: Prepending node_modules/.bin selected Bun 1.4.4. The role and database checks passed on the connected development database.
- **Reusable Pattern**: Check both Node and Bun versions before direct execution. Use the local Bun binary.

### Incident 2 — Outdated test doubles for local services and observer completion

- **Stage**: Phase 4
- **Occurrences**: 6
- **Symptom**: Telegram title tests stopped before generation. The checkout webhook test waited for a second deletion.
- **Root Cause**: The fixtures still modeled creation over HTTP and one observer deletion per request step.
- **Fix**: Provide local thread and placement methods and wait for one deletion after the last successful step. Use the real selection service in the cart fixture and supply the invoice amount and recovery callback in payment fixtures. For #418 and #448, use Social message IDs, the current stage decisions contract and its separate opening question. Assert that an assignment handback alone schedules a new event. For the API test, configure the metered reserve and defer dummy settlement until the first webhook.
- **Reusable Pattern**: Verify the stored result and the acknowledgement boundary when moving orchestration into a service.

### Incident 3 — A generated primary key defeated replay detection

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: Three parallel observer registrations produced three different messages.
- **Root Cause**: The generic insert discards a supplied primary key. A subsequent lookup by that key found no row.
- **Fix**: Look up a live payload within the locked channel. Match Telegram topic and avatar receipts by scoped payload while retaining database-generated IDs.
- **Reusable Pattern**: Verify identity with a database-backed replay. Test that the next operation after consumption gets its own ID.

### Incident 4 — Record access configuration in isolated assemblies

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: Integration fixtures failed with a missing record access provider before testing the operation.
- **Root Cause**: Standalone test assemblies did not install the record access hooks configured by the mounted API. Some mocks also replaced shared schemas.
- **Fix**: Install the Subject record access provider in RBAC fixtures and explicit isolated hooks in lower modules. Preserve shared schemas in mocks. Configure access in the isolated API tests and grant the operator access to the private fixture by its exact ID.
- **Reusable Pattern**: Build test assemblies with their actual record access and lifecycle dependencies.

### Incident 5 — RBAC build dependency cycle

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: Nx rejected the RBAC build before compilation. The shortest reported path was `@sps/rbac → @sps/middlewares → @sps/rbac`.
- **Root Cause**: Seven test files in RBAC and Agent imported global middleware or the Host renderer in `37c2efd385`. Nx counts test imports as project dependencies. Host, Agent, middleware and the modules they use could reach each other through those imports.
- **Fix**: Move HTTP composition tests to the API suites and the CRM rendering check to Host. Keep service assertions and shared fixtures in RBAC. Include the Nx workspace graph in the dependency checker. An independent topological sort ordered all 46 projects and all 36 build tasks for RBAC, Agent and middleware.
- **Reusable Pattern**: Check the entire project graph after moving tests. Keep `^tsc:build` and cycle detection enabled.

### Incident 6 — OAuth exchange needs a registered identity

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: Both exchanges returned 401, including the first one.
- **Root Cause**: The fixture used a guest subject. The real exchange requires a registered identity.
- **Fix**: Create a temporary identity for the disposable subject and remove its session and records after the test.
- **Reusable Pattern**: Exercise the same eligibility checks as the browser session.

### Incident 7 — Cart confirmation survived removal in a second tab

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The first tab showed a success label for an item that was no longer in the cart.
- **Root Cause**: The offer kept a local success result after the shared cart had updated.
- **Fix**: Clear the per-offer confirmation when the offer leaves the cart. Repeat double-click add and removal in separate tabs.
- **Reusable Pattern**: Verify both the shared quantity and the visible action state after remote changes.

### Incident 8 — First purchase returned internal recovery data

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The first response differed from a replay and exposed the request fingerprint.
- **Root Cause**: Checkout returned a repository result before removing internal state.
- **Fix**: Return the same public projection on both paths and verify the saved private state separately.
- **Reusable Pattern**: Compare complete responses and check ordinary reads and writes for private fields.

### Incident 9 — Service composition and payment checks lost established contracts

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: The Agent composition type check and the check for an older CloudPayments invoice failed.
- **Root Cause**: The notify handler hid a public constructor property. Reconciliation omitted the previously stored provider reference even when available.
- **Fix**: Retain the public readonly service and match an available provider reference in both CloudPayments confirmation paths. Retain the original assertion for the known reference on a signed webhook. The Billing rerun passed all 82 tests.
- **Reusable Pattern**: Test the populated reference and the recovery path after a lost response.

### Incident 10 — Fixture cleanup stopped at the currency or order

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The reservation and physical order tests left a test currency in use. The cart history cleanup sent an undefined order ID.
- **Root Cause**: The new and existing payment scenarios persist transaction currency links. The read projection of the product relation does not expose an order ID to this caller.
- **Fix**: Remove postings selected by the disposable invoice before removing the invoice. Read the cart and history IDs from the disposable subject. Clean up the failed runs by verified IDs in a transaction. The development order count returned to 12.
- **Reusable Pattern**: Validate teardown on the connected database, including denormalized results and protected payment evidence.

### Incident 11 — Receipt rendering requires Host

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: Checkout returned a server error during receipt recovery when only the two API processes were running.
- **Root Cause**: The configured order template needs the local Host renderer.
- **Fix**: Start Host on port 3000 alongside both APIs. The six HTTP scenarios then passed.
- **Reusable Pattern**: Start the renderer before testing a populated shop, and keep the receipt marker on a transport failure.

### Incident 12 — Execution inputs missing in scenario assemblies

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: The employee scenario saved a message but could not find pending work.
- **Root Cause**: The isolated app skipped the message and thread publishers installed by the mounted RBAC app.
- **Fix**: Configure the same access and publication hooks in createScenarioAssembly. Leave dispatch under scenario control. Use an offline token counter for rollback fixtures with a mocked provider. Exercise Social retry through the message worker and check its saved preparation count.
- **Reusable Pattern**: Check persisted publication signals before running a worker. Keep the network guard in a caller-owned transaction.

### Incident 13 — Approving a cart treated a proposal as a form submission

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The cart approval failed at the foreign key for a CRM request.
- **Root Cause**: The proposal ID identifies an Execution. The task was also using it as a Request ID.
- **Fix**: Use the existing cart-proposal relation. Assert one link to the original Execution and no CRM request link after replay.
- **Reusable Pattern**: Verify that every cause ID belongs to the endpoint named in its relation.

### Incident 14 — File cleanup and metadata edits could target a different object

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: A nested path could identify the wrong basename. A multipart field could change the published file location.
- **Root Cause**: The cleanup job discarded provider and folder information, and metadata edits accepted the storage location.
- **Fix**: Validate the complete provider path, protect published files and reject changes to the stored location. A colliding write leaves the existing object intact.
- **Reusable Pattern**: Check path collisions, metadata-only edits and jobs reclaimed by another worker.

### Incident 15 — A separate Telegram reporter remained enabled in the first local API run

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The local API logged server errors while the alert destination was configured. Delivery to Telegram is unconfirmed.
- **Root Cause**: The application bot and the exception reporter use separate credentials.
- **Fix**: Stop the test servers and clear the bug reporter token, chat and project in each subsequent test process. Inform the operator that the initial run could have sent the project, status, method, route and request ID.
- **Reusable Pattern**: Disable both integrations in the process environment before starting the API, Host or test runner.

### Incident 16 — An earlier failed reply blocked the next message

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The next question remained pending after a provider credential failure.
- **Root Cause**: The failure left its input unread but used a regular execution reply key. The dispatcher could not distinguish a terminal notice from outstanding work.
- **Fix**: Store the failure under its input event key. Recognize historical reply keys, skip checkout for failures and verify that the next message can run.
- **Reusable Pattern**: Check the second independent input after a terminal error as well as a replay of the first one.

### Incident 17 — A completed payment check was evaluated against a later assignment

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The original payment event could not recover its stored result after handover.
- **Root Cause**: The worker tested the new destination before identifying the completed check and its published reply.
- **Fix**: Resolve the delivered check using the original event, task, store, executor, revision and evidence before validating a new destination. Reject changed inputs.
- **Reusable Pattern**: Test both an old event and a distinct handback event with a second worker.

### Incident 18 — New SQL reads needed consistency tracking

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The SQL inventory flagged new lookups for the order, chat, source, file and profile.
- **Root Cause**: Some reads were missing table tracking. The inventory also cannot recognize the inherited trackRead wrapper.
- **Fix**: Track the tables in the function that issues the query, with ID filters where available. Include both Social placement relations.
- **Reusable Pattern**: Compare findings on changed lines with the existing inventory.

### Incident 19 — A delivery identifier could fail UUID validation

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: A stable notification ID derived by slicing an arbitrary hash could contain unsupported UUID version or variant bits.
- **Root Cause**: The first implementation added separators to a truncated digest.
- **Fix**: Use a version 5 UUID over the scoped event and verify it with the UUID validator as part of the concurrency test.
- **Reusable Pattern**: Use the same ID format that public route and model readers accept.

### Incident 20 — Project-wide lint reported duplicate imports

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The Ecommerce and RBAC lint targets failed. The first run also flagged a mutable test variable in the API fixtures.
- **Root Cause**: Several files imported the same module twice. The fixture variable was never reassigned.
- **Fix**: Consolidate imports and use const in the files already being edited. The second project run found eight duplicate imports in seven unchanged files. Leave those existing errors for their owners.
- **Reusable Pattern**: Compare each failing path with the working changes and run ESLint directly over every changed source file.

### Incident 21 — The API tests loaded a Bun-only WebSocket adapter in Node

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: Jest stopped before running the Observer checks because Bun was undefined.
- **Root Cause**: The global middleware entry point also loads the Consistency WebSocket adapter.
- **Fix**: Mock the Bun WebSocket factory in the Node fixtures. Keep the actual Observer, authorization and checkout handlers. Type the empty request headers and the partial consistency store explicitly.
- **Reusable Pattern**: Use the same runtime boundary as the existing Agent HTTP tests.

### Incident 22 — TypeScript reached four failing dependency targets after the cycle was removed

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: The RBAC build started its 31 prerequisites. Four stopped during compilation.
- **Root Cause**: The DB provider uses Bun's import.meta.dir, several shared tests have incompatible Jest and React types, and the PDF project specifies esModuleInterop=false under TypeScript 6.
- **Fix**: Reproduced 16 source diagnostics against the original source files, using the compiled dependency declarations for the DB provider. The original PDF configuration also reproduces TS5107. These separate compilation errors remain open.
- **Reusable Pattern**: Verify project ordering and compilation separately. Keep the original errors visible without disabling compiler checks.

### Incident 23 — Host could not name three types in public declarations

- **Stage**: Phase 4
- **Occurrences**: 1
- **Symptom**: Host compiled the application and then reported 21 TS4023 and TS4053 errors when checking declarations for Order, Knowledge Source and Subject.
- **Root Cause**: Exported Drizzle fields and service return values referred to three interfaces that only their declaring files could name. The earlier check for syntax and semantic errors skipped declaration generation.
- **Fix**: Export `IPurchaseAttempt`, `IIndexAttempt` and `ICartOrder` in their owning files. All 14 affected files emitted declarations without diagnostics. The JavaScript emitted for the three edited files was identical before and after the change.
- **Reusable Pattern**: Check declarations when changing inferred public types. Include services and Startup schemas that pass those types through.

### Incident 24 — Guest submissions failed permission resolution

- **Stage**: Phase 3 review
- **Occurrences**: 1
- **Symptom**: A guest with the correct access JWT received 403 before the Subject controller ran.
- **Root Cause**: The permission template omitted the Form ID. The direct Form endpoint also allowed submissions without a verified Subject.
- **Fix**: Remove direct submission. Register the complete Subject route through the Permission SDK and dump the permission snapshots. Verify the active session before the controller accepts the form.
- **Reusable Pattern**: Test both the global route permission and the token owner with a guest JWT from the running API.

### Incident 25 — A renderer failure reached checkout after settlement

- **Stage**: Phase 1 review
- **Occurrences**: 1
- **Symptom**: One of two API requests returned 500 after payment succeeded.
- **Root Cause**: The immediate receipt attempt propagated a Host connection error after the transaction had already committed.
- **Fix**: Release the receipt claim, log the deferred delivery and let the next check retry. Keep the notification pending until document delivery succeeds.
- **Reusable Pattern**: Exercise a missing Host, a controlled renderer outage and a lost client response separately.

### Incident 26 — A retention fixture left Redis connected

- **Stage**: Phase 1 review
- **Occurrences**: 1
- **Symptom**: Jest passed the assertions but did not exit.
- **Root Cause**: The assembled Subject opened a Redis client in addition to PostgreSQL.
- **Fix**: Disconnect the KV client in fixture teardown. The rerun exited normally.
- **Reusable Pattern**: Close both database and KV clients after exercising an assembled Subject.

### Incident 27 — The checkout scenario reused a local variable name

- **Stage**: Phase 1 review
- **Occurrences**: 1
- **Symptom**: TypeScript reported TS2451 for two declarations in the same scope.
- **Root Cause**: Both the HTTP responses and the stored Action rows were named attempts.
- **Fix**: Name the stored rows actions. The scenario and declaration checks passed.
- **Reusable Pattern**: Check scenarios alongside production files because Jest transpilation alone does not guarantee type safety.

## Summary

### Changes Made

- Implementation started on `37c2efd385`. The changes are in the original checkout. The review branch is `codex/issue-213`.
- The connected development database includes Knowledge Source 0002 and Action 0010. Order remains at 0009.
- Retain the same request ID for a retry. A new ID means a new operation. For CRM, the same Subject, Form and submission ID return the saved receipt. Changing the submitted values returns 409.
- A lost provider response may require review, including a legacy Stripe request without an invoice. A stale avatar upload cannot replace the winning selection. An already published File from the losing upload can remain unlinked because it can have other readers.
- Knowledge prepares ordinary updates and file replacements outside its write lock. Existing aggregate import and training calls that already own a transaction still control its lifetime.

### Pull Request

- [x] Opened [PR #532](https://github.com/singlepagestartup/singlepagestartup/pull/532) from `codex/issue-213` into `main`. The pull request is ready for review.

### Final Status

- [ ] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

---

**Last updated**: 2026-12-17T22:32:42Z
