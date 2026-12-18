---
issue_number: 299
issue_title: "Enforce the server/client boundary instead of relying on folder names"
start_date: 2026-12-18
plan_file: null
status: complete
completed_date: 2026-12-18
---

# Implementation Progress: ISSUE-299 - Browser SDK requests

**Started**: 2026-12-18
**Plan**: The hotfix covers the three reproduced browser request paths and their review checks. No separate framework feature or implementation plan is in scope. See the [baseline research](../../research/singlepagestartup/ISSUE-299.md).

## Phase Progress

### Phase 1: Correct browser requests and review the final diff

- [x] Started: 2026-12-18
- [x] Completed: 2026-12-18
- [x] Targeted verification: 88 tests across 12 Jest suites, ESLint, TypeScript for the nine touched TS/TSX files, Prettier, code placement and the Host production build.
- [x] All three request origin tests failed on `b325ce9ec9` and passed on `f60a620ee6`. In isolated Chromium all nine requests used the public origin. Previously seven selected localhost.
- [x] Local Host in Chromium with a simulated wallet, session and identity response. An identity lookup used the correct subject and public URL. A 403 produced one notification and no challenge.
- [ ] Repository checks have baseline failures. The same five Billing and RBAC dependency violations and the same three editorial checks fail on `b325ce9ec9` and the hotfix.

## Incident Log

<!-- incident-count: 1 -->

### Incident 1 — A mocked SDK hid the wrong origin

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The wallet tests passed when the browser selected the internal address. The first client SDK trial also displayed two notifications on failure.
- **Root Cause**: The old test replaced the lookup before the SDK chose its host. The client query and wallet form both reported the same error.
- **Fix**: Exercise the owning SDK with separate test origins, intercept the HTTP request and let the form report the failure once. Scope the lookup to the active connection.
- **Preventive Action**: Test the destination and user-visible result together. Recheck a denied lookup and a wallet change during an outstanding request.
- **References**: `f60a620ee6`, `WalletAuthentication.tsx`, `ClientComponent.spec.tsx`.

## Summary

### Changes Made

The wallet, order creation and legacy amount components use client SDKs. Checks cover the active wallet, failed reads, order cache timing, quantity changes and removal of the product attributes. The implementing agent reviews the entire change and repeats checks after corrections. No database or registry changes are required.

### Pull Request

- [x] PR created: [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544)
- [x] PR number: 544

### Final Status

- [x] Hotfix implementation and local review complete
- [ ] All repository checks passing
- [ ] Issue marked as Done

**Last updated**: 2026-12-18T13:37:02Z
