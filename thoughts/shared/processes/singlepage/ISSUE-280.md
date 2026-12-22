---
issue_number: 280
issue_title: "Verify email ownership before a password registration completes"
repository: singlepagestartup
created_at: 2026-12-16T15:33:31Z
last_updated: 2026-12-16T19:37:26Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-280 - Verify email ownership before a password registration completes

## Purpose

Record the handoff between research, planning and implementation for [#280](https://github.com/singlepagestartup/singlepagestartup/issues/280).

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review, outstanding release checks and a merge decision.

## Phase Notes

### Create

- Summary: The issue requires proof of email ownership before password registration completes.
- Outputs: `thoughts/shared/tickets/singlepage/ISSUE-280.md`
- Notes: The issue was already open with Project status `Research Needed`.

### Research

- Summary: Password registration completes immediately. The research covers the guest session, proof of address ownership, account linking, expiry, email delivery and the SDK and administrator setup that depend on immediate completion.
- Outputs: [Research report](../../research/singlepage/ISSUE-280.md) and [GitHub summary](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-7776547918). Project status verified as `Research in Review`.
- Notes: Three read-only GPT-6.2 Sol agents at xhigh inspected registration, verification and SDK consumers. All 164 selected tests passed in 21 Jest suites on Node.js 24.22.3. No database or live delivery tests ran. The working directory stayed on `codex/issue-375`. Existing payment and checkout changes and the triage report are unrelated to #280.

### Plan

- Summary: The four phases cover Studio previews, RBAC verification and linking, SDK and forms, then downstream upgrades and rollback. Existing sign-in methods and the final registration response stay compatible. Clients that register in one request need to add the confirmation step.
- Outputs: [Implementation plan](../../plans/singlepage/ISSUE-280.md) and [GitHub summary](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-7778535670).
- Notes: The owner accepted the research and approved the outline under core/20-plan step 4e. Verified Project status `Plan in Review`. The plan has 17 acceptance checks across four phases. Verified 20 command references against the workspace. Planning changed no application code and involved no migrations or live email tests.

### Implement

- Summary: The owner approved the plan. Three agents worked on delivery and verification, registration and client integration. The four phases are implemented on `codex/issue-280`.
- Outputs: [Progress and verification](../../handoffs/singlepage/ISSUE-280-progress.md#verification) and [upgrade guidance](../../../../tools/deployer/README.md#upgrading-password-registration).
- Notes: Confirmed `Ready for Dev`, then moved #280 to `In Dev`. All 4,951 scoped unit tests, six registration integration tests and five API scenarios passed. Of 96 failures in the wider integration run, 95 also occurred with the original code against the migrated database. The remaining test passed on retry. Global checks and manual verification remain open. The earlier run preceded the final browser fixes and compatibility checks.
- Browser follow-up: Fixed four saved Widget variants for password recovery. Moved registration errors below the submit button, highlighted invalid labels and added localized toasts. Verified the sign-in round trip, reset form and simulated code errors on the Host. All 32 targeted tests passed.

- Review: [#523](https://github.com/singlepagestartup/singlepagestartup/pull/523) includes implementation `5857fb9505`. Verified [the issue link](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-7783283042) and Project status `Code Review`. The final targeted runs passed 182 unit tests, seven PostgreSQL tests and five API scenarios. The production Host build passed. Chromium loaded registration, recovery and reset forms on that build without page errors. The [PR description](../../prs/singlepage/523_description.md) lists open verification items.

## Incident Log

<!-- incident-count: 16 -->

### Incident 1 — Missing ticket reference in the initial log

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The first draft lost its ticket path and intake status.
- **Root Cause**: An unquoted shell heredoc evaluated Markdown backticks.
- **Fix**: Restored both fields with a patch and checked the file. The issue comment used the helper's stdin with a quoted delimiter.
- **Preventive Action**: Use a patch or quoted heredoc for Markdown and supply dynamic fields separately.
- **References**: Create notes above and `.claude/helpers/gh_issue_comment.sh`.

### Incident 2 — Earlier records describe different authentication behavior

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Older research describes unconditional Subject creation, ordinary OAuth updates and free subscriptions. The OpenAPI response also differs from the handler.
- **Root Cause**: Historical notes describe their own revisions. The current schema lists HTTP 200 and top-level tokens while the handler returns HTTP 201 and a data envelope.
- **Fix**: Verified the live services, handler and SDK against local tests. Recorded the differences in the report without changing older artifacts or application code.
- **Preventive Action**: Trace registration through the current visitor check, Identity relation, authentication completion and SDK before relying on an old response contract.
- **References**: [#234](../../research/singlepage/ISSUE-234.md), [#213](../../research/singlepage/ISSUE-213.md), [#376](../../research/singlepage/ISSUE-376-platform-followup.md) and [#280 code references](../../research/singlepage/ISSUE-280.md#code-references).

### Incident 3 — The Studio password action has no equivalent in the current account form

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Studio already shows an option to add a password. The installed Subject form and its create handler only link a wallet.
- **Root Cause**: The Studio preview uses a local account and a provider form. The production variant has a different set of actions.
- **Fix**: Include the signed-in account in the Studio and SDK scope. Keep wallet linking separate and check that adding a password preserves the Subject and its roles.
- **Preventive Action**: Follow each preview action to the registered variant, SDK and actual handler before relying on it in an upgrade.
- **References**: [Studio password action](../../../../apps/studio/modules/rbac/subject/singlepage/me/identity/create/email-and-password/Component.tsx#L15), [Subject form](../../../../libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/identity/create-default/Component.tsx#L16) and [create handler](https://github.com/singlepagestartup/singlepagestartup/blob/dce2ed901d2f100c956db7719ff47e1d1148d3be/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/identity/create.ts#L18).

### Incident 4 — Local services shared default ports

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The default API and Storybook ports were already serving different projects. The first Studio interaction reloaded during Vite optimization.
- **Root Cause**: Other checkouts use the same local defaults and a cold Storybook can refresh the frame.
- **Fix**: Confirmed process working directories and used API port 4280 and Storybook port 4328. Repeated the browser checks after the dependency reload.
- **Preventive Action**: Check the listener and explicitly set API and Host origins for each scenario.
- **References**: `tools/testing/test-scenario-issue.sh`, `project.json`.

### Incident 5 — System Bun could not start the API

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Undici failed at startup while loading its Web IDL utilities.
- **Root Cause**: The shell resolved Bun 1.3.6 ahead of the installed project binary.
- **Fix**: Selected project Bun 1.4.4 and Node.js 24.22.3 for this checkout.
- **Preventive Action**: Check the runtime that actually runs the script and prefer the binaries from the project.
- **References**: `apps/api/server.ts`, `package.json`.

### Incident 6 — Action IDs are assigned during insertion

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: An accepted message was followed by an expired-challenge error. The current-address verifier also computed its hash before it knew the stored ID.
- **Root Cause**: The shared database repository discards caller-provided IDs. The original test doubles retained them.
- **Fix**: Use the persisted ID during activation and verification, under a separate send lock. Verify current-address codes from the previous release during their original lifetime.
- **Preventive Action**: Run the real Action repository in a test that starts with delivery and ends with consumption.
- **References**: `libs/shared/backend/api/src/lib/repository/database/index.ts`, `registration-code.integration.spec.ts`.

### Incident 7 — The terminal could echo the first digits

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The script could display digits typed as the prompt appeared.
- **Root Cause**: The prompt could become visible before silent input was active.
- **Fix**: Turned terminal echo off first and added traps to restore it. Checked the behavior in a local pseudo-terminal.
- **Preventive Action**: Test prompt timing, setup failures and repeat runs with synthetic credentials.
- **References**: `apps/api/create_rbac_subject.sh`.

### Incident 8 — Background work survived the request

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The first scenario passed its assertions but logged expired Action deletion failures and held the test process open.
- **Root Cause**: The existing asynchronous cleanup continued after the reservation transaction closed. The integration harness also kept a KV client open.
- **Fix**: Awaited the insert and expired-row cleanup in the Action service and disconnected the KV client at suite teardown. The #280 and #502 scenarios finished cleanly.
- **Preventive Action**: Check the exit status and logs in addition to the test count. Finish database effects before returning from the owner transaction.
- **References**: `libs/modules/rbac/models/action/backend/app/api/src/lib/service/singlepage/index.ts`, `registration.scenario.spec.ts`.

### Incident 9 — Studio icon naming and generated inventory

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Studio validation flagged the two icon aliases and missing module directories.
- **Root Cause**: The new previews called the shared icon Icon. The checked-in inventory covered 61 of 67 models.
- **Fix**: Restored the SharedIcon alias. Storybook rebuilt the local inventory. Remaining catalogue and publication story failures are tracked separately.
- **Preventive Action**: Use entity names from sibling components and separate generated inventory changes from the requested UI edits.
- **References**: `project.json`, `tools/studio/design-system/contracts.test.tsx`.

### Incident 10 — Module build stopped at the Nx task graph

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The RBAC TypeScript build could not resolve its dependency graph. Disabling prerequisite builds left unbuilt packages and source files outside the compiler root.
- **Root Cause**: The existing RBAC and middleware targets both require the other target. A direct compiler check also found filter values, transport options, a test fetch mock and an implicit return to fix in the changed files.
- **Fix**: Checked the edited files against tsconfig.base.json, supplied the missing filter value and transport metadata, used a fetch spy and returned undefined explicitly. The Nx graph remains unchanged.
- **Preventive Action**: Keep module build status distinct from a successful check of the files touched by an issue.
- **References**: `nx.json`, `libs/modules/rbac/tsconfig.json`, `libs/middlewares/src/lib/is-authorized/routes/singlepage.ts`.

### Incident 11 — Browser assertions timed out in Jest workers

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Four assertions across three UI suites timed out during the first full module run.
- **Root Cause**: The two long-running workers used enough memory to cause heavy swapping. The same suites passed together in an isolated run.
- **Fix**: Reran all 354 RBAC suites with a 750 MB idle-memory limit per worker. All 3,004 tests passed.
- **Preventive Action**: Bound worker memory on the full run and rerun timed-out suites in isolation before changing assertions.
- **References**: `npx nx run @sps/rbac:jest:test --workerIdleMemoryLimit=750MB`.

### Incident 12 — Comparing integration results across packages

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The combined comparison exhausted the Jest worker heap. The first Bun preload also intercepted modules outside the comparison.
- **Root Cause**: A root TypeScript configuration loaded more projects than each suite needed. Bun required a result for each path matching its loader filter.
- **Fix**: Used the project Jest configurations sequentially. Restricted the temporary Bun loader to tracked files changed for this issue. Loaded their original contents from Git in memory.
- **Preventive Action**: Use the same migrated database and a separate process per project. Check which source files the comparison actually loaded.
- **References**: The integration results in [Progress](../../handoffs/singlepage/ISSUE-280-progress.md#verification) compare against `9c530cb8db`.

### Incident 13 — Failures in the scoped integration run

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Six projects reported 96 failures, including one PostgreSQL event assertion.
- **Root Cause**: Most failures reported a missing record access provider. With the original sources on the same migrated database, 95 test names still failed. The remaining event assertion was intermittent. Its cause is unresolved.
- **Fix**: Compared all affected suites against the base sources. All 11 Consistency tests then passed on the current branch in isolation. Left the shared failures open.
- **Preventive Action**: Compare failures by test name and record the database state. A passing retry alone cannot establish the cause of an intermittent failure.
- **References**: `npm run test:integration:scoped -- --runInBand --output-style=static` and `apps/api/specs/integration/consistency.integration.spec.ts`.

### Incident 14 — Recovery pages rendered only their surrounding layout

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The forgot-password URL returned HTTP 200 without its form. The reset page used the same obsolete composition.
- **Root Cause**: The saved RBAC and Website Builder Widgets still named retired AI Chat variants. The local database and the four checked-in snapshots matched.
- **Fix**: Updated both pairs through their owning SDKs and exported just these records with the standard dump. Each retained its ID, copy, media and relations. Only variant and updatedAt changed.
- **Preventive Action**: Check both pages through the sign-in flow and verify that the inputs become usable in the browser. Check both layers for a matching Startup renderer before renaming a saved variant.
- **References**: [RBAC Widget upgrades](../../../../libs/modules/rbac/models/widget/README.md#upgrading-saved-variants) and [Website Builder Widget upgrades](../../../../libs/modules/website-builder/models/widget/README.md#framework-presentation).

### Incident 15 — Tracking reads for mixed-case email addresses

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The SQL read audit reported two new Identity queries. The original filter represented normalized email equality, while the query also matched older uppercase addresses.
- **Root Cause**: The audit only recognizes the direct tracking call. Tracking an exact lowercase value could also miss changes to a differently cased stored address.
- **Fix**: Tracked the case-insensitive lookup at collection scope, selected both providers in one bounded query and tracked the ID lookup by ID. The audit now matches all 148 findings on the base revision after normalizing line numbers.
- **Preventive Action**: Use the same dependency scope as the SQL predicate, including a wider scope for unsupported transformations.
- **References**: `libs/modules/rbac/models/identity/backend/app/api/src/lib/repository.ts` and `node tools/dev/audit-consistency-reads.mjs`.

### Incident 16 — The local preview did not expose the scenario cache controls

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The scenario preflight returned HTTP 404 before either test ran.
- **Root Cause**: The development API used for the browser checks ran with HTTP cache middleware disabled.
- **Fix**: Ran a separate API process with the required cache middleware on the connected development database for the duration of both suites. All five scenarios passed.
- **Preventive Action**: Keep preview and scenario settings independent. Confirm the cache preflight before interpreting a scenario result.
- **References**: `tools/testing/test-scenario-issue.sh` and `npm run test:scenario:issue`.

## Reusable Learnings

- A visitor can already hold a JWT. Check the visible Identity relations and the server's `authenticated` flag when verifying a transition from guest to account.
- Trace registration callers outside the browser. `apps/api/create_rbac_subject.sh` reads the Identity and attempts password login immediately after registration.
- The [RBAC service assembly](../../../../libs/modules/rbac/backend/app/api/src/lib/services.ts#L63) exposes Action, Identity, Role and the owning relation services. [Subject repository locks](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts#L2163) reuse a local Consistency transaction. Separate SDK HTTP requests do not share that transaction.
