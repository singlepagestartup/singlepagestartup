---
issue_number: 280
issue_title: "Verify email ownership before a password registration completes"
start_date: 2026-12-16T17:19:49Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-280.md
status: complete
completed_date: 2026-12-16
---

# Implementation Progress: ISSUE-280 - Verify email ownership before a password registration completes

**Started**: 2026-12-16
**Plan**: [#280](../../plans/singlepagestartup/ISSUE-280.md)

## Phase Progress

### Phase 1: Studio previews

- [x] Started: 2026-12-16T17:19:49Z
- [x] Completed: 2026-12-16T17:25:06Z
- [ ] Automated verification: Storybook built. Three unrelated Studio catalogue and publication checks failed.

**Notes**: Both registration layouts were exercised in Storybook at 375px, including submission, focus, invalid and expired code, resend limits and delivery errors. The test code belongs only to Studio. User verification remains pending.

### Phase 2: Email verification and account linking

- [x] Started: 2026-12-16T17:25:06Z
- [x] Completed: 2026-12-16T17:30:14Z
- [ ] Automated verification: Migration, consistency and the registration integration suite passed. The full RBAC integration target failed.

**Notes**: The Action uses the ID returned by PostgreSQL. Consumption precedes the account transaction. The database test covers rollback after a role failure and the two directions of Google linking. Existing passwords work without a date of verification.

### Phase 3: SDK and forms

- [x] Started: 2026-12-16T17:30:14Z
- [x] Completed: 2026-12-16T17:36:56Z
- [ ] Automated verification: All 3,007 RBAC unit tests passed, including the Startup wrapper. Global build and lint checks remain blocked.

**Notes**: Both SDK layers, the standalone and embedded registration forms and both settings layouts use the new flow. The SDK tests also cover an older API and an overridden Startup code request.

### Phase 4: Downstream upgrades and rollback

- [x] Started: 2026-12-16T17:34:40Z
- [x] Completed: 2026-12-16T17:36:57Z
- [ ] Automated verification: All 23 scoped unit targets and all five API scenarios passed. The scoped integration and module dependency checks failed.

**Notes**: Permission exported and seeded through an isolated standard dump. Added upgrade guidance and account scenarios. The local script fixture verified interactive setup, hidden input, repeat runs, delivery failure and owner checks. A comparison against the pre-migration backup matched the original 32 credentials, 23 Identity links, 57 role links, 50 profiles, 42 profile links and 11 order links.

## Incident Log

<!-- incident-count: 13 -->

Read the [process log](../../processes/singlepagestartup/ISSUE-280.md) first. Existing PayKeeper, checkout and triage edits belong to separate work. The original branch and the merged main revision have identical trees.

### Incident 1 — Local services shared default ports

- **Occurrences**: 1
- **Stage**: Phase 1 and 4
- **Symptom**: The default API and Storybook ports were already serving different projects. The first Studio interaction reloaded during Vite optimization.
- **Root Cause**: Other checkouts use the same local defaults and a cold Storybook can refresh the frame.
- **Fix**: Confirmed process working directories and used API port 4280 and Storybook port 4328. Repeated the browser checks after the dependency reload.
- **Reusable Pattern**: Check the listener and explicitly set API and Host origins for each scenario.

### Incident 2 — System Bun could not start the API

- **Occurrences**: 1
- **Stage**: Phase 4
- **Symptom**: Undici failed at startup while loading its Web IDL utilities.
- **Root Cause**: The shell resolved Bun 1.3.6 ahead of the installed project binary.
- **Fix**: Selected project Bun 1.4.4 and Node.js 24.22.3 for this checkout.
- **Reusable Pattern**: Check the runtime that actually runs the script and prefer the binaries from the project.

### Incident 3 — Action IDs are assigned during insertion

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: An accepted message was followed by an expired-challenge error. The current-address verifier also computed its hash before it knew the stored ID.
- **Root Cause**: The shared database repository discards caller-provided IDs. The original test doubles retained them.
- **Fix**: Use the persisted ID during activation and verification, under a separate send lock. Verify current-address codes from the previous release during their original lifetime.
- **Reusable Pattern**: Run the real Action repository in a test that starts with delivery and ends with consumption.

### Incident 4 — The terminal could echo the first digits

- **Occurrences**: 1
- **Stage**: Phase 4
- **Symptom**: The script could display digits typed as the prompt appeared.
- **Root Cause**: The prompt could become visible before silent input was active.
- **Fix**: Turned terminal echo off first and added traps to restore it. Checked the behavior in a local pseudo-terminal.
- **Reusable Pattern**: Test prompt timing, setup failures and repeat runs with synthetic credentials.

### Incident 5 — Background work survived the request

- **Occurrences**: 1
- **Stage**: Phase 2 and 4
- **Symptom**: The first scenario passed its assertions but logged expired Action deletion failures and held the test process open.
- **Root Cause**: The existing asynchronous cleanup continued after the reservation transaction closed. The integration harness also kept a KV client open.
- **Fix**: Awaited the insert and expired-row cleanup in the Action service and disconnected the KV client at suite teardown. The #280 and #502 scenarios finished cleanly.
- **Reusable Pattern**: Check the exit status and logs in addition to the test count. Finish database effects before returning from the owner transaction.

### Incident 6 — Studio icon naming and generated inventory

- **Occurrences**: 1
- **Stage**: Phase 1 and 3
- **Symptom**: Studio validation flagged the two icon aliases and missing module directories.
- **Root Cause**: The new previews called the shared icon Icon. The checked-in inventory covered 61 of 67 models.
- **Fix**: Restored the SharedIcon alias. Storybook rebuilt the local inventory. Remaining catalogue and publication story failures are tracked separately.
- **Reusable Pattern**: Use entity names from sibling components and separate generated inventory changes from the requested UI edits.

### Incident 7 — Module build stopped at the Nx task graph

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: The RBAC TypeScript build could not resolve its dependency graph. Disabling prerequisite builds left unbuilt packages and source files outside the compiler root.
- **Root Cause**: The existing RBAC and middleware targets both require the other target. A direct compiler check also found filter values, transport options, a test fetch mock and an implicit return to fix in the changed files.
- **Fix**: Checked the edited files against tsconfig.base.json, supplied the missing filter value and transport metadata, used a fetch spy and returned undefined explicitly. The Nx graph remains unchanged.
- **Reusable Pattern**: Keep module build status distinct from a successful check of the files touched by an issue.

### Incident 8 — Browser assertions timed out in Jest workers

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: Four assertions across three UI suites timed out during the first full module run.
- **Root Cause**: The two long-running workers used enough memory to cause heavy swapping. The same suites passed together in an isolated run.
- **Fix**: Reran all 354 RBAC suites with a 750 MB idle-memory limit per worker. All 3,004 tests passed.
- **Reusable Pattern**: Bound worker memory on the full run and rerun timed-out suites in isolation before changing assertions.

### Incident 9 — Comparing integration results across packages

- **Occurrences**: 1
- **Stage**: Phase 2 and 4
- **Symptom**: The combined comparison exhausted the Jest worker heap. The first Bun preload also intercepted modules outside the comparison.
- **Root Cause**: A root TypeScript configuration loaded more projects than each suite needed. Bun required a result for each path matching its loader filter.
- **Fix**: Used the project Jest configurations sequentially. Restricted the temporary Bun loader to tracked files changed for this issue. Loaded their original contents from Git in memory.
- **Reusable Pattern**: Use the same migrated database and a separate process per project. Check which source files the comparison actually loaded.

### Incident 10 — Failures in the scoped integration run

- **Occurrences**: 1
- **Stage**: Phase 2 and 4
- **Symptom**: Six projects reported 96 failures, including one PostgreSQL event assertion.
- **Root Cause**: Most failures reported a missing record access provider. With the original sources on the same migrated database, 95 test names still failed. The remaining event assertion was intermittent. Its cause is unresolved.
- **Fix**: Compared all affected suites against the base sources. All 11 Consistency tests then passed on the current branch in isolation. Left the shared failures open.
- **Reusable Pattern**: Compare failures by test name and record the database state. A passing retry alone cannot establish the cause of an intermittent failure.

### Incident 11 — Recovery pages rendered only their surrounding layout

- **Occurrences**: 1
- **Stage**: Phase 3 and 4
- **Symptom**: The forgot-password URL returned HTTP 200 without its form. The reset page used the same obsolete composition.
- **Root Cause**: The saved RBAC and Website Builder Widgets still named retired AI Chat variants. The local database and the four checked-in snapshots matched.
- **Fix**: Updated both pairs through their owning SDKs and exported just these records with the standard dump. Each retained its ID, copy, media and relations. Only variant and updatedAt changed.
- **Reusable Pattern**: Check both pages through the sign-in flow and verify that the inputs become usable in the browser. Check both layers for a matching Startup renderer before renaming a saved variant.

### Incident 12 — Tracking reads for mixed-case email addresses

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: The SQL read audit reported two new Identity queries. The original filter represented normalized email equality, while the query also matched older uppercase addresses.
- **Root Cause**: The audit only recognizes the direct tracking call. Tracking an exact lowercase value could also miss changes to a differently cased stored address.
- **Fix**: Tracked the case-insensitive lookup at collection scope, selected both providers in one bounded query and tracked the ID lookup by ID. The audit now matches all 148 findings on the base revision after normalizing line numbers.
- **Reusable Pattern**: Use the same dependency scope as the SQL predicate, including a wider scope for unsupported transformations.

### Incident 13 — The local preview did not expose the scenario cache controls

- **Occurrences**: 1
- **Stage**: Phase 4
- **Symptom**: The scenario preflight returned HTTP 404 before either test ran.
- **Root Cause**: The development API used for the browser checks ran with HTTP cache middleware disabled.
- **Fix**: Ran a separate API process with the required cache middleware on the connected development database for the duration of both suites. All five scenarios passed.
- **Reusable Pattern**: Keep preview and scenario settings independent. Confirm the cache preflight before interpreting a scenario result.

## Verification

### Passed

- `npm run test:unit:scoped -- --parallel=1 --workerIdleMemoryLimit=750MB --output-style=static` passed 4,951 tests across 23 projects, including 3,007 RBAC tests.
- All six [registration integration tests](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/registration-code.integration.spec.ts) passed on the connected development database. They covered concurrent attempts, rollback, legacy login, ownership checks and linking. Email delivery was simulated.
- `npm run test:scenario:issue -- singlepagestartup 280` passed both scenarios. The same command for #502 passed three. The new scenarios include recovery after a profile setup failure.
- The migration and Consistency check passed. After all runs, the fields listed in Phase 4 still matched the pre-migration snapshot with no additional rows across those six tables.
- Storybook built successfully. Playwright exercised both registration layouts at 375 px. Direct TypeScript and ESLint checks passed for all 88 changed TypeScript files. Code placement, shell syntax and `git diff --check` passed.

### Follow-up after browser feedback

The registration form now marks the affected field and its label, shows a persistent alert below the submit button and displays one localized toast. A successful resend clears the alert and restores the code field. Both Studio previews share the updated field and alert layout.

After these edits, 32 tests passed in the form, SDK and Widget suites. Direct TypeScript and ESLint checks passed for the three edited TSX files. The wider results above predate this follow-up.

Playwright verified the invalid-code state and resend using simulated registration responses at 375 px and 1,154 px. On the connected Host, the sign-in link opened a usable recovery form and the return link restored sign-in. Reset showed two password fields. Saving remained disabled without a link code and became available with a test fragment and matching passwords. No email was sent and no password was changed during these checks.

### Checks before review

Commit `5857fb9505` contains the implementation. All 182 targeted unit tests, seven registration integration tests and five API scenarios passed. A duplicate signup with a valid code preserved the original owner, password and null verification date. An existing Google account also signed in by provider ID with a null verification date. TypeScript diagnostics and ESLint passed for all 88 changed TS/TSX files. Relation checks, Consistency, OpenAPI registration references, shell syntax and code placement passed. The production Host build passed. Chromium loaded registration, recovery and reset forms on that build without page errors.

The repository-wide SQL read audit reported the same 148 findings as the base after normalizing line numbers. The implementation excludes the pre-existing payment and checkout changes in the development directory. Review the [PR verification list](../../prs/523_description.md) before merging.

### Open checks

- `npm run test:integration:scoped -- --runInBand --output-style=static` passed 288 tests, skipped six and failed 96. With the original sources from `9c530cb8db` on the same migrated database, the same 95 tests failed across RBAC, Knowledge, Billing, CRM, Ecommerce and API. All 11 Consistency tests passed on an isolated rerun with the changes. The intermittent event assertion remains unexplained.
- The Nx RBAC build stopped at the existing cycle between RBAC and middleware. The RBAC lint target found six duplicate imports in five unchanged files. The dependency check flagged five existing imports in Billing and RBAC Execution.
- After Storybook regenerated the inventory, `npm run studio:validate` passed 151 checks and failed three. The expected model count, Billing transaction entry and Publication Editor story still diverge. Generated inventory changes were excluded.
- Manual confirmation remains open for all four phases in the [plan](../../plans/singlepagestartup/ISSUE-280.md). Live mail delivery, live Google sign-in, a downstream installation with Startup overrides and a deployment rollback have not been exercised. The administrator script was checked with a local terminal fixture.

## Summary

### Changes Made

Implementation on `codex/issue-280` from `9c530cb8db` covers the Studio previews, SDK, password registration, Google linking, Identity evidence, Permission seed and administrator bootstrap. Authentication still returns the existing token pair after successful verification.

### Pull Request

- [x] PR created: [#523](https://github.com/singlepagestartup/singlepagestartup/pull/523)
- [x] PR number: 523. [Submitted for Code Review](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-7783283042).

### Final Status

- [x] All four implementation phases completed
- [ ] All automated verification passed
- [x] Issue submitted for code review

---

**Last updated**: 2026-12-16T19:37:26Z
