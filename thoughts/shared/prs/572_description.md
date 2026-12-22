## Summary

Closes #240.

A successful test command could skip a project, miss the selected file or leave a local API running. The runner now verifies the files Jest executed and separates unit, integration, API scenario and browser checks. Startup projects can adapt navigation and data readers while sharing checks for identity, amounts, access and saved records.

## Changes

- Group each moved operation and its tests in a named folder. For example, the RBAC execution service now has `mcp/index.ts` and `mcp/unit.spec.ts`. A behavior with several test types can have its own folder, such as `wake/unit.spec.ts` and `wake/integration.spec.ts`.
- Preserve both Jest naming styles. A module can keep `scenario.spec.ts` beside the operation and register it in the owning issue’s `scenario.json`. Issue #304 exercises the public asset controller this way. Cross-module scenarios stay under the project and issue.
- Validate Nx targets, filters, file paths and Jest reports. Support individual files from the shell and VS Code. Check credentials before starting a private API, limit shutdown time and keep API addresses out of diagnostics.
- Cover guest registration with a cart, account switching, logout, password and profile changes, purchase history, subscriptions, chat, private downloads and administration. Check both sides of a relation and verify access after a store administrator changes it.
- Require fresh wallet consent when an unpaid result changes at the same price. Keep the paid original available if receipt generation fails. Fix local reads, exact Blob selection and repeated module generation with Startup overrides.
- Name SDK imports by module and entity in the Host routes for private media, images, email and Telegram. Apply the same convention to imported schemas in Code Review.
- Update the tester and Code Review rules in `.agents`. The [browser catalog](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/tools/testing/authentication/README.md) and [original audit](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/thoughts/shared/research/singlepagestartup/ISSUE-240-test-audit.md) record the outcomes these tests protect.

## Verification

### After the folder changes

- [x] Compared Jest `--listTests` results before and after mapping the moved files. All 850 unit, 104 integration and 32 API scenario files stayed in their suites. No duplicates or omissions.
- [x] `npm run test:unit:scoped -- --output-style=static --skip-nx-cache` exposed three stale fixture imports. After fixing them, reran both affected projects with `node tools/testing/test-scoped.mjs unit --projects=api,host --output-style=static --skip-nx-cache`. The latest results for all 42 targets total 7,167 passing cases.
- [x] `npm run test:integration:scoped -- --output-style=static --skip-nx-cache` passed 578 cases across 21 targets. `npm run test:tools:testing` passed 32 checks. `npm run test:file` ran the moved RBAC MCP unit file.
- [x] Ran `npm run test:scenario:issue -- singlepagestartup 304` and repeated it for #160. All eight checks passed across a module scenario and an issue-local scenario.
- [x] Built API and MCP with Bun using Next’s bundled tracing dependency via `NODE_PATH`. Opened `/ru` in Chromium on port 3000 and verified the API on port 4000.
- [x] Checked file placement, record attributes, backend inheritance and framework rules. ESLint and SDK import checks passed on the affected source files.
- [ ] Repository-wide SDK and dependency checks still report 222 naming violations, four module violations and four Nx cycles. The focused TypeScript comparison found the same 29 diagnostics before and after the moves.

### Final Host verification

- [x] Ran `npm run host:build -- --skip-nx-cache --output-style=static` in an isolated output directory. Next.js compiled, checked types and generated pages. Rebuilt API and MCP with Bun.
- [x] Started the production build locally. The Russian homepage returned 200. Unauthenticated GET and HEAD requests for private media returned 401 with private, no-store caching. An invalid media target and a missing image template returned 404. Both notification generators returned 403 without operator credentials.
- [x] Reran the Host unit and integration targets with `node tools/testing/test-scoped.mjs` and `--projects=host --skip-nx-cache`. All 313 unit and eight integration tests passed. The SDK naming check passed on all 797 source files in the PR. The four edited routes have three pre-existing ESLint warnings about `any` and no lint errors.

### Earlier runs on this branch

- [x] Ran #160 twice with cleanup checks, #152 and #154 with a disposable buyer, and all ten #213 checks with two APIs. Both APIs still answered after the suite.
- [x] Verified `test:file` from VS Code and the shell for MCP and a temporary Startup SDK consumer. Listed the literal Host path with brackets.
- [x] Chromium covered 29 cases across authentication, account, administration, metadata, publications and chat history. Six of seven authentication cases passed together. The cart removal case timed out on reload and passed separately without a code change. Both default and overridden steps detected a wrong quantity and a disclosed order in controlled probes.
- [x] Ran 64 Studio checks. The full Chromium suite was not repeated for the folder changes.

## Notes

- [Verification log and original case mapping](https://github.com/singlepagestartup/singlepagestartup/blob/db1ddb4e5d26a7d9e26db3fe6c9e781d10c83515/thoughts/shared/handoffs/singlepagestartup/ISSUE-240-progress.md). The audit records 5,994 cases in 1,061 files at their original paths. Moving files preserves the existing checks. No new database migration.
- Earlier Chromium runs used a test provider and a local MCP tool to read GitHub. They covered a revised PDF at ₽5, insufficient funds, a repeated confirmation in another tab, a second visitor and an unavailable GitHub response. The second tab replayed the request after settlement. The wallet integration suite checks concurrent settlement.
- M2Commerce verified the shared sign-in and checkout review at ₽990. A forced ₽991 expectation failed. Payment and restricted downloads were tested in SPS. No M2Commerce code or production data changed.

## Downstream migration

1. Reconcile Startup overrides with each moved operation. Update direct `name.ts` references to `name/index.ts` and fixture imports from `request.fixture` and `checkout.fixture` to `request/fixture` and `checkout/fixture`. Extensionless operation imports still work.
2. Keep legacy Jest patterns and route `unit.spec.ts`, `integration.spec.ts` and `scenario.spec.ts` to separate targets, including TSX equivalents. Register workspace-relative module paths in `moduleScenarios` under `apps/api/specs/scenario/<project>/issue-<n>/scenario.json`. Compare `--listTests` by suite and run the owning issue in the child project.
3. Forward Jest arguments, return a complete report and provide the required test identities. Supply two development APIs for multi-process tests. Use the exit status for success and the configured host and selected port for diagnostics.
4. Override only differing version 1 steps. Preserve cart totals after login, permission denials, account isolation and record IDs across changes of screen. Keep the existing download step when adding a chat preview reader.
5. Review any custom settlement logic. Invalidate obsolete consent, preserve the invoice, release only the paid original and allow receipt retries. Use folder-relative names for local files and exact Blob paths. Repeating module generation preserves project-owned routes and targets.
6. Verify scoped commands, an individual file and the applicable browser journeys on a populated development database. Repeat the same-price replacement and confirm one charge, the revised download and denial to a second account.
