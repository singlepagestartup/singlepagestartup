---
issue_number: 299
issue_title: "Enforce the server/client boundary instead of relying on folder names"
repository: singlepagestartup
created_at: 2026-12-18T12:07:08Z
last_updated: 2026-12-18T13:37:02Z
status: active
current_phase: complete
---

# Process Log: ISSUE-299 - Enforce the server/client boundary instead of relying on folder names

## Purpose

Record the evidence and handoff for [#299](https://github.com/singlepagestartup/singlepagestartup/issues/299).

## Phase Status

- Create: completed
- Research: completed
- Plan: not_started
- Implement: completed
- Current phase: complete
- Next step: Code Review of [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544), then merge if approved.

## Phase Notes

### Create

- Summary: Existing GitHub issue. Entry status was Research Needed.
- Outputs: thoughts/shared/tickets/singlepagestartup/ISSUE-299.md
- Notes: The issue had no comments at intake.

### Research

- Summary: Three client components constructed seven requests to localhost in isolated Chromium with a different public API origin. The wallet flow stopped before the challenge on a simulated lookup error. The Host error page no longer loads /500.
- Outputs: [Research](../../research/singlepagestartup/ISSUE-299.md), [resolved paths](../../research/singlepagestartup/ISSUE-299-imports.tsv), [GitHub summary](https://github.com/singlepagestartup/singlepagestartup/issues/299#issuecomment-7840319532).
- Notes: Project status confirmed as Research in Review. All 42 focused tests passed. No live API, real wallet, new full Host build or production traffic. The review separates the request defect from the scope of schema delivery.
- Review follow-up: Section 6 records in-memory Chromium comparisons, two React Flight component paths and the limits of a direct-call check. The client adapter removed all seven localhost requests in this probe. A failed identity lookup produced duplicate notifications. The legacy amount variant is a documented placeholder. No phase transition.

### Plan

- Summary: The hotfix covers three reproduced SDK mismatches, regression tests and the review workflow.
- Outputs: No separate feature plan.
- Notes: The existing component and SDK architecture stays in place. A global import ban and splitting form validation from Drizzle are outside the agreed scope.

### Implement

- Summary: The wallet identity lookup, order creation and five dependent amount reads now use the public API origin. Code Review covers the full change before a readiness report or commit.
- Outputs: [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544), [verification](../../handoffs/singlepagestartup/ISSUE-299-progress.md), [PR description](../../prs/544_description.md).
- Notes: All 88 targeted tests and the Host build passed. Five module dependency findings and three editorial failures also occur on the base revision. The PR does not change their owners.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — The September issue describes an interim implementation

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Neither the /500 SDK call nor the logger path existed in the reported files.
- **Root Cause**: PR #288 changed its export strategy before merge. A later Host change made the fallback independent.
- **Fix**: Verified the final commits and traced current client requests.
- **Preventive Action**: Match each historical import to the current revision before setting scope.
- **References**: ada697a93d, 410823f903, [PR #288](https://github.com/singlepagestartup/singlepagestartup/pull/288#issuecomment-5823470894).

### Incident 2 — Interrupted graph analysis

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The execution session and active agent handles disappeared during the first graph walk.
- **Root Cause**: The tool session reset. The underlying trigger was not established.
- **Fix**: Rechecked HEAD, workspace files and Project status. Resumed read-only investigations and reran the walk with bounded memory. Resolved Studio aliases relative to its own configuration. Verified all 3,301 links in the path table.
- **Preventive Action**: Keep intermediate results in the session scratchpad until verification finishes. Count unresolved local imports by application.
- **References**: b325ce9ec9, apps/studio/tsconfig.json, tsconfig.base.json, ISSUE-299-imports.tsv.

### Incident 3 — Shell Bun differs from the project version

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Loading operator-secret with Bun 1.3.6 failed in undici before the marker comparison.
- **Root Cause**: The shell selected Homebrew Bun 1.3.6 instead of the installed project version 1.4.4.
- **Fix**: Repeated both imports with node_modules/.bin/bun. The middleware loaded and the direct server-only import threw.
- **Preventive Action**: Verify the runtime version against README.md before interpreting an import failure.
- **References**: README.md:555, Dockerfile:4, libs/middlewares/src/lib/operator-secret/index.ts:1.

### Incident 4 — A mocked SDK hid the wrong origin

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The wallet tests passed when the browser selected the internal address. The first client SDK trial also displayed two notifications on failure.
- **Root Cause**: The old test replaced the lookup before the SDK chose its host. The client query and wallet form both reported the same error.
- **Fix**: Exercise the owning SDK with separate test origins, intercept the HTTP request and let the form report the failure once. Scope the lookup to the active connection.
- **Preventive Action**: Test the destination and user-visible result together. Recheck a denied lookup and a wallet change during an outstanding request.
- **References**: `f60a620ee6`, `WalletAuthentication.tsx`, `ClientComponent.spec.tsx`.

## Reusable Learnings

- Observe the final fetch URL with distinct server and public origins. Mocking the SDK hides which host its factory captured.
- Separate a runtime import, a server function reference, an emitted chunk and an executed request. Each needs different evidence.
