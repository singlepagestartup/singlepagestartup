## Summary

Closes #385

Administrators can investigate server errors in **Settings → Logs**. The timeline and table share the same filters. An event opens in the right panel with its recorded context, other errors sharing its request ID and a link to the verified RBAC Subject when available.

## Changes

- Search by `requestId` or `subjectId`, filter by status, route, message or event type, and group errors by route. Copy a link to the current filters and event. Follow **Requested by → Subject → Relations → Identities** without losing the selected event.
- Sort routes by the latest error so expiring events cannot move a route between pages. Exclude values without dropping choices beyond the first 100. A single retry refreshes the list and chart after a joint failure.
- Read events, details and summaries through admin-only endpoints with private, uncached responses. Reset stale reads when the active account changes in another tab.
- Collect selected Console and Pino error fields outside the request path. Store them in an installation-specific PostgreSQL index. Events disappear from reads after 14 days. Agent deletes expired rows in batches every five minutes.

## Verification

The review covered the branch against `addaf9d4c7`. Local checks used synthetic events.

- [x] `npm run host:build -- --skip-nx-cache`, `npm run studio:storybook:build` and Bun builds of the API and collector with external packages.
- [x] TypeScript checks for Host, API and Studio. ESLint passed on all 81 changed TypeScript and JavaScript files.
- [x] 438 targeted Jest tests, including seven PostgreSQL tests, 16 Bun tests for the collector and backups, 13 Admin V2 relation checks and 17 deployment configuration tests.
- [x] All 150 Studio tests passed in a separate run with the default timeout. Both workspace layers passed validation.
- [x] `check:record-attributes`, `check:frontend-components`, `check:sdk-imports`, `check:backend-inheritance`, `check:framework-startup` and `check:thoughts`.
- [x] Studio browser preview with synthetic events before review. Checked status filters, ID search, route grouping, nested relations and return navigation.
- [ ] `npm run check:module-dependencies` reports four existing violations in Billing Transaction and RBAC Execution. The affected files match `main`.
- [ ] `studio:validate` hit test timeouts in two runs. Its editorial check also fails independently because `.codex/skills/tester/SKILL.md` lacks the required editorial section. That file matches `main`.
- [ ] `npm run openapi:build` with Redocly 2.98.0 rejects 196 incorrectly capitalized references in 142 files unchanged from `main`. The new Agent operation has 200 and 403 responses. All other operations in its YAML match `main`.
- [ ] On staging, compare the API responses for an administrator and a second visitor without admin access. Verify that logout in another tab clears the log without repeated access checks for the previous account.

## Downstream migration

Installations using Admin V2, API logging or custom Startup overrides need the provider migration `0016_purple_tempest` and the seeded `diagnostics-purge-expired` Agent schedule. Use a separate source per installation. Set `SPS_DIAGNOSTICS_SOURCE` for production and `PREVIEW_SPS_DIAGNOSTICS_SOURCE` for preview to override the hostname defaults. Follow the [deployment guide](tools/deployer/README.md#finding-an-api-error) to grant the collector restricted access, configure delivery and exclude event rows from long-lived backups.

Review custom admin guards, SDK reads, session handling and settings panels. Restart route pagination after upgrading. Custom readers can still send inclusion arrays and should also accept exclusion filters such as `{"exclude":["403"]}`. Before rollout, verify journal rotation and replay, isolation across installations, the 14-day read cutoff and physical deletion on the next scheduled Agent run using synthetic events.

## Notes

Related events are recorded errors with the same request ID. The log does not capture every operation in a request. Linux journal delivery and scheduled cleanup still need an end-to-end check on a deployment.
