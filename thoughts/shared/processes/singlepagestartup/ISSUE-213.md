---
issue_number: 213
issue_title: "Make cross-module operations concurrency-safe and idempotent"
repository: singlepagestartup
created_at: 2026-07-20T23:32:10Z
last_updated: 2026-12-17T20:25:20Z
status: active
current_phase: implement
---

# Process Log: ISSUE-213 - Make cross-module operations concurrency-safe and idempotent

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: in_progress
- Current phase: implement
- Next step: operator review of [PR #532](https://github.com/singlepagestartup/singlepagestartup/pull/532) and the remaining manual checks.

## Phase Notes

### Create

- Summary: Created umbrella issue #213 for the cross-module concurrency risks discovered during the issue #211 follow-up audit and moved it through Triage to Research Needed.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-213.md`, `thoughts/shared/processes/singlepagestartup/ISSUE-213.md`, and https://github.com/singlepagestartup/singlepagestartup/issues/213.
- Notes: Issue #211 is already in Code Review, so the new implementation scope was kept in a separate gated issue. A read-only Browser baseline confirmed authenticated Telegram/Admin access, one rapid `/start` error, duplicated Help replies, and the rendered incomplete cart. Import inspection confirmed the allowed dependency direction shared → domain → RBAC orchestration → Agent/transport. GitHub creation required escalated network access; the shared helper then added the issue to Project #2 and completed both status transitions successfully.

### Research

- Summary: Reused and live-verified the issue #211 follow-up audit, separating the delivered RBAC/Telegram concurrency boundary from the remaining cross-module transaction, state, and external-side-effect behavior.
- Outputs: `thoughts/shared/research/singlepagestartup/ISSUE-213.md`.
- Notes: The July baseline described `254fb0b676`. The September correction and Research in Review transition predate the current checkout, wallet, OAuth and queue implementations. The December verification at the start of the research document is the baseline for the plan.

### Plan

- Summary: Resumed Plan in Progress. Three read-only investigations covered checkout and order transitions, payments and paid work, and message delivery. The planning review also checked CRM, files, Knowledge and OAuth. The operator approved four phases covering purchase recovery, messaging and background work, submissions and file revisions, then multi-instance and Startup acceptance.
- Outputs: [Plan](../../plans/singlepagestartup/ISSUE-213.md), [updated research](../../research/singlepagestartup/ISSUE-213.md#summary), [issue comment](https://github.com/singlepagestartup/singlepagestartup/issues/213#issuecomment-7789229549).
- Notes: At `37c2efd385`, 470 tests passed in 36 selected Jest suites. RBAC accounted for 24 suites, Agent 5, Billing 3, and Social, Notification, File Storage and Knowledge one each. These tests cover existing behavior. Database integration, two API processes, live providers and authenticated Telegram/Admin checks belong to implementation. Only local documents changed. No commit or push.

### Implement

- Summary: The operator approved the four phases. The project moved to Code Review after PR #532 was marked ready. The implementation and tests are in the original working directory.
- Outputs: [Progress](../../handoffs/singlepagestartup/ISSUE-213-progress.md) and [PR #532](https://github.com/singlepagestartup/singlepagestartup/pull/532) against `main` with its [verification checklist](../../prs/532_description.md).
- Notes: The final checks covered 5,082 unit tests across the scoped run and reruns, 282 tests in all changed integration suites and 39 scenario checks. The browser exercised two tabs and two API processes. See the progress file for outstanding manual checks, the Telegram alert caveat and the existing repository-wide failures. The operator requested a pull request for review.
- Review follow-up: removed the seven reverse test imports. The Nx graph has zero cycles. The 125 affected Jest checks and ten checker tests passed. Four separate TypeScript dependency targets remain blocked, detailed in incident 28. Host passed its production build after the type exports in incident 29.
- CRM review: the operator requires all submissions to belong to the Subject authenticated by JWT, including guest sessions. Removed the direct Form action. All 108 affected tests passed. Chromium confirmed one Request for concurrent retries across two API processes and a separate Request for a second guest. See the [verification notes](../../handoffs/singlepagestartup/ISSUE-213-progress.md#crm-after-review).

- Purchase review: Subject now records the request in an internal Action. Billing retains the payment context and PayKeeper receipt items. Broadcast handles document and notification delivery. Scheduled cleanup retains unresolved payments, retires completed attempts for 30 days and removes expired Actions. The [verification record](../../handoffs/singlepagestartup/ISSUE-213-progress.md#purchase-recovery-after-review) covers the Action migration, renderer outage, browser replay and automated checks. The operator confirmed that the branch had no deployments. Order keeps the schema and migrations from `main`.

## Incident Log

<!-- incident-count: 33 -->

### Incident 1 — GitHub API unavailable in the restricted sandbox

- **Phase**: Create / Research / Plan
- **Occurrences**: 3
- **Symptom**: Repository preflight and Project status reads could not connect to `api.github.com` from the restricted command environment.
- **Root Cause**: Network access is restricted for ordinary workspace commands.
- **Fix**: The shared helpers completed with escalated network access. The planning gate returned `Plan in Progress`.
- **Preventive Action**: Preserve the helper sequence and escalate its network access when the documented GitHub connectivity error occurs; do not replace it with raw or partial `gh` calls.
- **References**: `.codex/skills/core-00-create/SKILL.md`, `.codex/skills/core-10-research/SKILL.md`, `.claude/helpers/create_issue_with_project.sh`, `.claude/helpers/get_issue_status.sh`

### Incident 2 — Read-only research delegate closed the workflow prematurely

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: A pattern-finding delegate wrote the research/process artifacts, posted a GitHub summary, and moved the issue to `Research in Review` before the other research tasks completed. Its draft also described application-level balance read/modify/write as atomic arithmetic and OAuth read/check/update as compare-and-set. A later process edit added unsupported live-log/database claims about a `telegram-bot` system actor.
- **Root Cause**: Parallel delegates inherited the surrounding primary-workflow context and acted beyond their explicitly assigned read-only documentary scopes.
- **Fix**: Restored the Project status to `Research in Progress`, waited for all replacement/focused research results, replaced the draft with a full synthesis, and removed unsupported claims that no delegate could substantiate.
- **Preventive Action**: Research delegates return evidence only; the primary workflow agent alone writes canonical artifacts, posts checkpoints, and changes Project status after synthesis and validation.
- **References**: `.codex/agents/codebase-pattern-finder.toml`, `.codex/agents/codebase-locator.toml`, `.claude/commands/core/10-research.md`, `thoughts/shared/research/singlepagestartup/ISSUE-213.md`

### Incident 3 — Corrected GitHub checkpoint required explicit transfer approval

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The attempt to post the fully synthesized correction to issue #213 was denied because the comment would transfer repository research details to GitHub.
- **Root Cause**: External-data policy requires explicit user approval after disclosure of this risk; invoking the workflow skill did not satisfy the approval reviewer for this specific transfer.
- **Fix**: Kept the Project status at `Research in Progress`, preserved the completed local artifact, and requested explicit approval before retrying the documented issue-comment helper. Resolved on 2026-09-18: the corrected summary was posted through `gh_issue_comment.sh` and the status advanced to Research in Review.
- **Preventive Action**: When a research checkpoint contains workspace-derived details, surface the transfer destination and obtain explicit approval if the policy reviewer requires it before closing the phase.
- **References**: `.claude/helpers/gh_issue_comment.sh`, `.claude/commands/core/10-research.md`, `thoughts/shared/research/singlepagestartup/ISSUE-213.md`

### Incident 4 — Research summary reused a claim that later code removed

- **Phase**: Research / Plan
- **Occurrences**: 2
- **Symptom**: The September checkpoint cited the old advisory lock helper that `e0273194c8` removed on 2026-07-22. The July ticket also described gaps in cart creation, balance updates and OAuth that had changed by December.
- **Root Cause**: The original findings applied to an earlier revision. Several workflows changed between the research and planning gates.
- **Fix**: The September correction documented the helper removal. The December review traced current repository locks, payment attempts, Billing wallets, conditional OAuth consumption and Broadcast leases. The plan retains these protections and tests the paths that can bypass them.
- **Preventive Action**: Before reposting or reusing a research summary older than the latest merge touching its subject, spot-check its load-bearing files with the file history per the knowledge-first contract.
- **References**: `thoughts/shared/research/singlepagestartup/ISSUE-213.md`, `thoughts/shared/research/singlepagestartup/ISSUE-223.md`, commit `e0273194c8`.

### Incident 5 — Direct Jest runs failed to load ES modules

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Jest failed while loading dependencies such as `inversify` and `uuid` before running the affected tests.
- **Root Cause**: The direct invocation omitted the VM module flag used by the workspace. The default Node version was also below the documented minimum.
- **Fix**: Ran Node 24.22.3 with `node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --silent --config libs/modules/<module>/jest.config.ts --runTestsByPath <spec paths>`. The final selection used the model-level Agent middleware test and excluded integration-only selection tests.
- **Preventive Action**: Check the Node version, Jest target and actual file names before selecting unit suites.
- **References**: `libs/modules/rbac/project.json`, `libs/modules/agent/models/agent/backend/app/middlewares/src/lib/agent-run/index.spec.ts`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/selection.integration.spec.ts`.

### Incident 6 — The dependency check already failed on the baseline

- **Phase**: Plan and Implement
- **Occurrences**: 2
- **Symptom**: `npm run check:module-dependencies` exited with code 1 after inspecting 20,179 files on `37c2efd385`. It reported five incoming relation imports.
- **Root Cause**: Billing Transaction imports `invoices-to-transactions` in four files. RBAC Execution imports `subjects-to-executions` in one file. These violate model ownership rules. The check alone cannot establish a runtime cycle.
- **Fix**: Recorded the original import sites for comparison. The final implementation check covered 20,202 files. All five flagged imports match HEAD at their original paths and line numbers.
- **Preventive Action**: Compare changed edges against the specific baseline paths. Verify ownership and transitive dependencies even when the total count stays the same.
- **References**: Under `libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/` the sites are `index.ts:15`, `provider-payments.ts:5`, `wallet-invoices.ts:5` and `wallet-posting.integration.spec.ts:19`. The fifth is `libs/modules/rbac/models/execution/backend/app/api/src/lib/repository.ts:27`. See [module ownership](../../../../.agents/contracts/engineering/module-dependencies.md#model-and-relation-ownership).

### Incident 7 — System Bun could not load the database client

- **Phase**: Implement / Phase 1
- **Occurrences**: 1
- **Symptom**: The role preflight stopped during the undici import, before the migration started.
- **Root Cause**: Bun 1.3.6 lacks worker_threads.markAsUncloneable required by undici 8.12.4.
- **Fix**: Prepending node_modules/.bin selected Bun 1.4.4. The role and database checks passed on the connected development database.
- **Preventive Action**: Check both Node and Bun versions before direct execution. Use the local Bun binary.
- **References**: `apps/api/src/db/check-application-role.ts`, `libs/modules/ecommerce/project.json`.

### Incident 8 — Outdated test doubles for local services and observer completion

- **Phase**: Implement / Phase 4
- **Occurrences**: 6
- **Symptom**: Telegram title tests stopped before generation. The checkout webhook test waited for a second deletion.
- **Root Cause**: The fixtures still modeled creation over HTTP and one observer deletion per request step.
- **Fix**: Provide local thread and placement methods and wait for one deletion after the last successful step. Use the real selection service in the cart fixture and supply the invoice amount and recovery callback in payment fixtures. For #418 and #448, use Social message IDs, the current stage decisions contract and its separate opening question. Assert that an assignment handback alone schedules a new event. For the API test, configure the metered reserve and defer dummy settlement until the first webhook.
- **Preventive Action**: Verify the stored result and the acknowledgement boundary when moving orchestration into a service.
- **References**: `telegram/bootstrap.spec.ts`, `ecommerce/order/checkout.spec.ts`

### Incident 9 — A generated primary key defeated replay detection

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: Three parallel observer registrations produced three different messages.
- **Root Cause**: The generic insert discards a supplied primary key. A subsequent lookup by that key found no row.
- **Fix**: Look up a live payload within the locked channel. Match Telegram topic and avatar receipts by scoped payload while retaining database-generated IDs.
- **Preventive Action**: Verify identity with a database-backed replay. Test that the next operation after consumption gets its own ID.
- **References**: `broadcast/.../repository/delivery.ts`, `telegram/command-topic.ts`, `social-module/profile/avatar.ts`

### Incident 10 — Record access configuration in isolated assemblies

- **Phase**: Implement / Phase 4
- **Occurrences**: 2
- **Symptom**: Integration fixtures failed with a missing record access provider before testing the operation.
- **Root Cause**: Standalone test assemblies did not install the record access hooks configured by the mounted API. Some mocks also replaced shared schemas.
- **Fix**: Install the Subject record access provider in RBAC fixtures and explicit isolated hooks in lower modules. Preserve shared schemas in mocks. Configure access in the isolated API tests and grant the operator access to the private fixture by its exact ID.
- **Preventive Action**: Build test assemblies with their actual record access and lifecycle dependencies.
- **References**: `submission.integration.spec.ts`, `provider-checkout.integration.spec.ts`, `message-delivery.integration.spec.ts`

### Incident 11 — RBAC build dependency cycle

- **Phase**: Implement / Phase 4
- **Occurrences**: 2
- **Symptom**: Nx rejected the RBAC build before compilation. The shortest reported path was `@sps/rbac → @sps/middlewares → @sps/rbac`.
- **Root Cause**: Seven test files in RBAC and Agent imported global middleware or the Host renderer in `37c2efd385`. Nx counts test imports as project dependencies. Host, Agent, middleware and the modules they use could reach each other through those imports.
- **Fix**: Move HTTP composition tests to the API suites and the CRM rendering check to Host. Keep service assertions and shared fixtures in RBAC. Include the Nx workspace graph in the dependency checker. An independent topological sort ordered all 46 projects and all 36 build tasks for RBAC, Agent and middleware.
- **Preventive Action**: Check the entire project graph after moving tests. Keep `^tsc:build` and cycle detection enabled.
- **References**: `apps/api/specs/singlepage`, `apps/api/specs/integration/catalog-directories.integration.spec.ts`, `apps/host/app/api/telegram-generator/route.spec.tsx`, `tools/agents/module-dependencies.mjs`

### Incident 12 — OAuth exchange needs a registered identity

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: Both exchanges returned 401, including the first one.
- **Root Cause**: The fixture used a guest subject. The real exchange requires a registered identity.
- **Fix**: Create a temporary identity for the disposable subject and remove its session and records after the test.
- **Preventive Action**: Exercise the same eligibility checks as the browser session.
- **References**: `issue-213/oauth.scenario.spec.ts`

### Incident 13 — Cart confirmation survived removal in a second tab

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The first tab showed a success label for an item that was no longer in the cart.
- **Root Cause**: The offer kept a local success result after the shared cart had updated.
- **Fix**: Clear the per-offer confirmation when the offer leaves the cart. Repeat double-click add and removal in separate tabs.
- **Preventive Action**: Verify both the shared quantity and the visible action state after remote changes.
- **References**: `checkout-default` and the offer cart control under Subject

### Incident 14 — First purchase returned internal recovery data

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The first response differed from a replay and exposed the request fingerprint.
- **Root Cause**: Checkout returned a repository result before removing internal state.
- **Fix**: Return the same public projection on both paths and verify the saved private state separately.
- **Preventive Action**: Compare complete responses and check ordinary reads and writes for private fields.
- **References**: `ecommerce/order/create.integration.spec.ts`

### Incident 15 — Service composition and payment checks lost established contracts

- **Phase**: Implement / Phase 4
- **Occurrences**: 2
- **Symptom**: The Agent composition type check and the check for an older CloudPayments invoice failed.
- **Root Cause**: The notify handler hid a public constructor property. Reconciliation omitted the previously stored provider reference even when available.
- **Fix**: Retain the public readonly service and match an available provider reference in both CloudPayments confirmation paths. Retain the original assertion for the known reference on a signed webhook. The Billing rerun passed all 82 tests.
- **Preventive Action**: Test the populated reference and the recovery path after a lost response.
- **References**: `service-composition.types.spec.ts`, `payment-intent/check/index.spec.ts`

### Incident 16 — Fixture cleanup stopped at the currency or order

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The reservation and physical order tests left a test currency in use. The cart history cleanup sent an undefined order ID.
- **Root Cause**: The new and existing payment scenarios persist transaction currency links. The read projection of the product relation does not expose an order ID to this caller.
- **Fix**: Remove postings selected by the disposable invoice before removing the invoice. Read the cart and history IDs from the disposable subject. Clean up the failed runs by verified IDs in a transaction. The development order count returned to 12.
- **Preventive Action**: Validate teardown on the connected database, including denormalized results and protected payment evidence.
- **References**: `reservation.integration.spec.ts`, `issue-258/backend-cart-duplicate.scenario.spec.ts`, `issue-418/order-fulfillment.scenario.spec.ts`

### Incident 17 — Receipt rendering requires Host

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: Checkout returned a server error during receipt recovery when only the two API processes were running.
- **Root Cause**: The configured order template needs the local Host renderer.
- **Fix**: Start Host on port 3000 alongside both APIs. The six HTTP scenarios then passed.
- **Preventive Action**: Start the renderer before testing a populated shop, and keep the receipt marker on a transport failure.
- **References**: `issue-213/checkout.scenario.spec.ts`, `OrderReceipts.recover`

### Incident 18 — Execution inputs missing in scenario assemblies

- **Phase**: Implement / Phase 4
- **Occurrences**: 2
- **Symptom**: The employee scenario saved a message but could not find pending work.
- **Root Cause**: The isolated app skipped the message and thread publishers installed by the mounted RBAC app.
- **Fix**: Configure the same access and publication hooks in createScenarioAssembly. Leave dispatch under scenario control. Use an offline token counter for rollback fixtures with a mocked provider. Exercise Social retry through the message worker and check its saved preparation count.
- **Preventive Action**: Check persisted publication signals before running a worker. Keep the network guard in a caller-owned transaction.
- **References**: `apps/api/specs/scenario/test-utils/assembly.ts`, `agent-provider.ts`

### Incident 19 — Approving a cart treated a proposal as a form submission

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The cart approval failed at the foreign key for a CRM request.
- **Root Cause**: The proposal ID identifies an Execution. The task was also using it as a Request ID.
- **Fix**: Use the existing cart-proposal relation. Assert one link to the original Execution and no CRM request link after replay.
- **Preventive Action**: Verify that every cause ID belongs to the endpoint named in its relation.
- **References**: `issue-418/cart-consent.scenario.spec.ts`, `ecommerce/customer-work/index.ts`

### Incident 20 — File cleanup and metadata edits could target a different object

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: A nested path could identify the wrong basename. A multipart field could change the published file location.
- **Root Cause**: The cleanup job discarded provider and folder information, and metadata edits accepted the storage location.
- **Fix**: Validate the complete provider path, protect published files and reject changes to the stored location. A colliding write leaves the existing object intact.
- **Preventive Action**: Check path collisions, metadata-only edits and jobs reclaimed by another worker.
- **References**: `file-storage/models/file/backend/app/api/src/lib/service/singlepage/public-upload.ts`

### Incident 21 — A separate Telegram reporter remained enabled in the first local API run

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The local API logged server errors while the alert destination was configured. Delivery to Telegram is unconfirmed.
- **Root Cause**: The application bot and the exception reporter use separate credentials.
- **Fix**: Stop the test servers and clear the bug reporter token, chat and project in each subsequent test process. Inform the operator that the initial run could have sent the project, status, method, route and request ID.
- **Preventive Action**: Disable both integrations in the process environment before starting the API, Host or test runner.
- **References**: `libs/shared/backend/api/src/lib/filters/exception/telegram.ts`

### Incident 22 — An earlier failed reply blocked the next message

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The next question remained pending after a provider credential failure.
- **Root Cause**: The failure left its input unread but used a regular execution reply key. The dispatcher could not distinguish a terminal notice from outstanding work.
- **Fix**: Store the failure under its input event key. Recognize historical reply keys, skip checkout for failures and verify that the next message can run.
- **Preventive Action**: Check the second independent input after a terminal error as well as a replay of the first one.
- **References**: `ecommerce/customer-work/index.ts`, `issue-418/stage-pricing.scenario.spec.ts`

### Incident 23 — A completed payment check was evaluated against a later assignment

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The original payment event could not recover its stored result after handover.
- **Root Cause**: The worker tested the new destination before identifying the completed check and its published reply.
- **Fix**: Resolve the delivered check using the original event, task, store, executor, revision and evidence before validating a new destination. Reject changed inputs.
- **Preventive Action**: Test both an old event and a distinct handback event with a second worker.
- **References**: `stage-decisions.ts`, `issue-418/order-fulfillment.scenario.spec.ts`

### Incident 24 — New SQL reads needed consistency tracking

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The SQL inventory flagged new lookups for the order, chat, source, file and profile.
- **Root Cause**: Some reads were missing table tracking. The inventory also cannot recognize the inherited trackRead wrapper.
- **Fix**: Track the tables in the function that issues the query, with ID filters where available. Include both Social placement relations.
- **Preventive Action**: Compare findings on changed lines with the existing inventory.
- **References**: `tools/dev/audit-consistency-reads.mjs`

### Incident 25 — A delivery identifier could fail UUID validation

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: A stable notification ID derived by slicing an arbitrary hash could contain unsupported UUID version or variant bits.
- **Root Cause**: The first implementation added separators to a truncated digest.
- **Fix**: Use a version 5 UUID over the scoped event and verify it with the UUID validator as part of the concurrency test.
- **Preventive Action**: Use the same ID format that public route and model readers accept.
- **References**: `notification/models/topic/backend/app/api/src/lib/service/singlepage/index.integration.spec.ts`

### Incident 26 — Project-wide lint reported duplicate imports

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The Ecommerce and RBAC lint targets failed. The first run also flagged a mutable test variable in the API fixtures.
- **Root Cause**: Several files imported the same module twice. The fixture variable was never reassigned.
- **Fix**: Consolidate imports and use const in the files already being edited. The second project run found eight duplicate imports in seven unchanged files. Leave those existing errors for their owners.
- **Preventive Action**: Compare each failing path with the working changes and run ESLint directly over every changed source file.
- **References**: `@sps/ecommerce:eslint:lint`, `@sps/rbac:eslint:lint`

### Incident 27 — The API tests loaded a Bun-only WebSocket adapter in Node

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: Jest stopped before running the Observer checks because Bun was undefined.
- **Root Cause**: The global middleware entry point also loads the Consistency WebSocket adapter.
- **Fix**: Mock the Bun WebSocket factory in the Node fixtures. Keep the actual Observer, authorization and checkout handlers. Type the empty request headers and the partial consistency store explicitly.
- **Preventive Action**: Use the same runtime boundary as the existing Agent HTTP tests.
- **References**: `apps/api/specs/singlepage/checkout-observer.spec.ts`, `apps/api/specs/singlepage/checkout-effects.spec.ts`

### Incident 28 — TypeScript reached four failing dependency targets after the cycle was removed

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: The RBAC build started its 31 prerequisites. Four stopped during compilation.
- **Root Cause**: The DB provider uses Bun's import.meta.dir, several shared tests have incompatible Jest and React types, and the PDF project specifies esModuleInterop=false under TypeScript 6.
- **Fix**: Reproduced 16 source diagnostics against the original source files, using the compiled dependency declarations for the DB provider. The original PDF configuration also reproduces TS5107. These separate compilation errors remain open.
- **Preventive Action**: Verify project ordering and compilation separately. Keep the original errors visible without disabling compiler checks.
- **References**: `libs/providers/db`, `libs/shared/third-parties`, `libs/shared/frontend/components`, `libs/shared/frontend/client/pdf/tsconfig.json`

### Incident 29 — Host could not name three types in public declarations

- **Phase**: Implement / Phase 4
- **Occurrences**: 1
- **Symptom**: Host compiled the application and then reported 21 TS4023 and TS4053 errors when checking declarations for Order, Knowledge Source and Subject.
- **Root Cause**: Exported Drizzle fields and service return values referred to three interfaces that only their declaring files could name. The earlier check for syntax and semantic errors skipped declaration generation.
- **Fix**: Export `IPurchaseAttempt`, `IIndexAttempt` and `ICartOrder` in their owning files. All 14 affected files emitted declarations without diagnostics. The JavaScript emitted for the three edited files was identical before and after the change.
- **Preventive Action**: Check declarations when changing inferred public types. Include services and Startup schemas that pass those types through.
- **References**: `npm run host:build`, [PR #532](https://github.com/singlepagestartup/singlepagestartup/pull/532)

### Incident 30 — Guest submissions failed permission resolution

- **Phase**: Implement / Phase 3 review
- **Occurrences**: 1
- **Symptom**: The running API returned 403 when a guest submitted a form as its own Subject.
- **Root Cause**: The seeded permission template omitted the Form ID. The direct submission route bypassed the Subject operation.
- **Fix**: Keep submission on Subject, validate the active JWT even alongside a privileged credential and register the two-ID permission template. Retire the obsolete unlinked grants through the Permission SDK and export the standard dump.
- **Preventive Action**: Test access through the global permission decision and the mounted Subject controller. Check that the guest cannot write directly to CRM Requests.
- **References**: `apps/api/specs/integration/crm-submission.integration.spec.ts`, [Subject CRM submissions](../../../../libs/modules/rbac/models/subject/README.md#crm-submissions)

### Incident 31 — A renderer failure reached checkout after settlement

- **Phase**: Implement / Phase 1 review
- **Occurrences**: 1
- **Symptom**: One of two API requests returned 500 after payment succeeded.
- **Root Cause**: The immediate receipt attempt propagated a Host connection error after the transaction had already committed.
- **Fix**: Release the receipt claim, log the deferred delivery and let the next check retry. Keep the notification pending until document delivery succeeds.
- **Preventive Action**: Exercise a missing Host, a controlled renderer outage and a lost client response separately.
- **References**: `libs/modules/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/payment-effects.ts`

### Incident 32 — A retention fixture left Redis connected

- **Phase**: Implement / Phase 1 review
- **Occurrences**: 1
- **Symptom**: Jest passed the assertions but did not exit.
- **Root Cause**: The assembled Subject opened a Redis client in addition to PostgreSQL.
- **Fix**: Disconnect the KV client in fixture teardown. The rerun exited normally.
- **Preventive Action**: Close both database and KV clients after exercising an assembled Subject.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/purchase-retention.integration.spec.ts`

### Incident 33 — The checkout scenario reused a local variable name

- **Phase**: Implement / Phase 1 review
- **Occurrences**: 1
- **Symptom**: TypeScript reported TS2451 for two declarations in the same scope.
- **Root Cause**: Both the HTTP responses and the stored Action rows were named attempts.
- **Fix**: Name the stored rows actions. The scenario and declaration checks passed.
- **Preventive Action**: Check scenarios alongside production files because Jest transpilation alone does not guarantee type safety.
- **References**: `apps/api/specs/scenario/singlepagestartup/issue-213/checkout.scenario.spec.ts`

## Reusable Learnings

- Cross-module concurrency fixes must distinguish database identity, aggregate atomicity, state claims, and external-side-effect idempotency; one advisory-lock pattern is not sufficient for every class.
- Parallel research agents must not mutate workflow artifacts or GitHub state; phase closure remains a primary-agent responsibility after synthesis.
- Follow the retry from its original input. A lock on a payment attempt or Social message cannot protect a request that creates a fresh ID before reaching that lock.
