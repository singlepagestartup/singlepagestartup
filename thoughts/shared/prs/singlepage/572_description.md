## Summary

Closes #240.

The default test commands could miss entire projects, report success without running the requested file or leave a local API running. This change checks what Jest actually ran and separates unit tests, integration tests, API scenarios and browser journeys. Startup projects can change navigation and readers while keeping shared checks for identity, amounts, access and saved records.

## Changes

- Validate the Nx project list and Jest targets. Reject empty filters, missing files and incomplete reports. Run a literal unit path from the terminal or the VS Code test task. Check scenario credentials before starting services, isolate private APIs and bound shutdown.
- Cover guest registration with an existing cart, password and profile changes, account switching, logout, purchase history, subscriptions, chat, private downloads and administration in Chromium. Exercise mobile and desktop navigation, both ends of a relation, changes to store access and protected receipts. Keep SDK and persistence tests for distinct failures.
- Invalidate pending wallet consent when an unpaid result changes at the same price. Keep the paid original available if creating the receipt fails. Fix local file reads, exact Blob selection and repeated module generation with Startup changes.
- Document the [browser journeys](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/tools/testing/authentication/README.md), [testing convention](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/.agents/contracts/engineering/testing.md) and [audit decisions](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/thoughts/shared/research/singlepagestartup/ISSUE-240-test-audit.md). Code Review and the tester skill use the same rules.

## Verification

- [x] `npm run test:unit:scoped -- --output-style=static --skip-nx-cache` passed 7,167 Jest cases in 850 files across 42 targets, plus 30 tool checks. The local test API was stopped and `apps/mcp/.env` was absent.
- [x] `npm run test:integration:scoped -- --output-style=static --skip-nx-cache` passed 578 cases in 104 files across 21 targets. The full rerun followed three fixture corrections for current RBAC grants.
- [x] Ran #160 twice with cleanup checks, #152 and #154 with a disposable buyer, and all ten #213 checks with two APIs. Both APIs still answered after the suite.
- [x] Verified `test:file` from VS Code and the shell for MCP and a temporary Startup SDK consumer. Listed the literal Host path with brackets.
- [x] Chromium covered 29 cases across authentication, account, administration, metadata, publications and chat history. Six of seven authentication cases passed together. The cart removal case timed out on reload and passed separately without a code change. Both default and overridden steps detected a wrong quantity and a disclosed order in controlled probes.
- [x] Ran 64 Studio checks, focused TypeScript, ESLint and Prettier, and the record, backend inheritance and framework checks. SDK import checks passed for 353 changed source files. Built API and MCP with Bun using Next’s bundled tracing dependency via `NODE_PATH`. Host ran in Next development mode.
- [ ] Repository-wide `check:sdk-imports` and `check:module-dependencies` still report the baseline findings below.

## Notes

- [Verification log and original case mapping](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/thoughts/shared/handoffs/singlepagestartup/ISSUE-240-progress.md). The audit covers 5,994 cases in 1,061 original files. The approved scope keeps existing coverage until a replacement catches the same failure. The log separates work in this PR from upstream changes and recommendations on unchanged files.
- Earlier Chromium runs used a test provider and a local MCP tool to read GitHub. They covered a revised PDF at ₽5, insufficient funds, a repeated confirmation in another tab, a second visitor and an unavailable GitHub response. The second tab replayed the request after settlement. The wallet integration suite checks concurrent settlement.
- M2Commerce verified the shared sign-in and checkout review at ₽990. A forced ₽991 expectation failed. Payment and restricted downloads were tested in SPS. No M2Commerce code or production data changed.
- No new database migration. The existing repository-wide SDK naming and dependency checks still report 237 imports, four module violations and four Nx cycles. The reported sources are unchanged from the base. The scoped checks and baseline comparison are recorded in the log.

## Downstream migration

Projects with custom Nx targets, browser steps, order fulfillment, storage providers or generator scripts should check these paths after merging.

1. Register each Jest configuration with its own target, keep scenarios outside unit discovery and update direct paths for moved tests. Forward Jest arguments and return a complete report. Configure the required test identities per issue. Reuse an API only when explicitly selected and trusted. Multi-process tests require two development APIs.
2. Override only differing version 1 steps. Preserve cart totals after login, permission denials, account isolation and record IDs across changes of screen. Keep the existing download step when adding a chat preview reader.
3. Review any custom settlement logic. Invalidate obsolete consent, preserve the invoice, release only the paid original and allow receipt retries. Use folder-relative names for local files and exact Blob paths. Repeating module generation preserves project-owned routes and targets.
4. Verify scoped commands, an individual file and the applicable browser journeys on a populated development database. Repeat the same-price replacement and confirm one charge, the revised download and denial to a second account.
