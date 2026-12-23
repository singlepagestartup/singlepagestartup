## Summary

Closes #385

Administrators can investigate server errors in **Settings → Logs**. The timeline and table share the same filters. An event opens in the right panel with its recorded context, other errors sharing its request ID and a link to the verified RBAC Subject when available.

## Changes

- Search by `requestId` or `subjectId`, filter by status, route, message or event type, and group errors by route. Copy a link to the current filters and event. Follow **Requested by → Subject → Relations → Identities** without losing the selected event.
- Sort routes by the latest error so expiring events cannot move a route between pages. Exclude values without dropping choices beyond the first 100. A single retry refreshes the list and chart after a joint failure.
- Read events, details and summaries through the RBAC Subject SDK. The page shows only API data. An empty index shows an empty log. The [Studio stories](apps/studio/README.md#admin-v2-error-log) render the same controls using eight local events and two sample Subjects. Only the demo and tests use fixtures.
- Check normal private HTTP grants for the three reads and a separate grant for manual Agent cleanup. A session change clears cached data and refetches only active queries for the new session or queries without a session partition.
- Collect selected Console and Pino error fields outside the request path. Store them in an installation-specific PostgreSQL index. Events disappear from reads after 14 days. Agent deletes expired rows in batches every five minutes.

## Access and storage

The collector reads the server journal. Admin V2 reads the PostgreSQL index directly through the [diagnostics API](apps/api/README.md#admin-v2-diagnostics). Agent only handles retention. A recorded `subjectId` identifies the original caller when verified. The current reader's permissions govern access to the log and the linked Subject.

- Each GET under `/api/rbac/subjects/diagnostics` has its own permission. For a reader role, grant `/events`, `/events/:uuid` and `/summary` under that prefix. Entry to Admin V2 still requires the `admin` role.
- Manual cleanup uses `POST /api/agent/agents/diagnostics-purge-expired`. Scheduled runs keep the usual operator credential and lease check.
- Without a matching permission, the administrator's `HTTP * *` applies. A permission without roles makes the route public in RBAC. These operations reject public or incomplete decisions. Link that permission to a role or remove it.

## Verification

Reviewed against `addaf9d4c7` with synthetic events.

- [x] Host build without Nx cache, API and collector builds with Bun and external packages, TypeScript for all three and ESLint on all 93 changed TypeScript and JavaScript files.
- [x] Storybook build, Studio TypeScript, 154 Studio tests, manifests and both workspace layers. Chromium checks at 1360 and 390 px covered filters, route grouping, nested records, empty results, Retry and an expired link without API calls.
- [x] 541 targeted Jest tests including seven PostgreSQL checks. Covered private grants and denials, account changes, filters, linked forms, isolation, replay and the 14-day cutoff.
- [x] 16 collector and backup tests on Bun 1.3.6 and 1.4.5, 13 Admin V2 relation checks and 17 deployment configuration tests.
- [x] `check:record-attributes`, `check:frontend-components`, `check:sdk-imports`, `check:backend-inheritance`, `check:framework-startup` and `check:thoughts`.
- [ ] `check:module-dependencies` still reports four existing violations in Billing Transaction and RBAC Execution. `agents:editorial:test` flags the missing editorial section in the tester skill. The affected files match `main`.
- [ ] The previous `openapi:build` run with Redocly 2.98.0 rejected 196 case mismatches in 142 files unchanged from `main`. Verified the Agent operation's 200 and 403 responses separately and compared all other operations in its YAML with `main`.
- [ ] On staging, check the Linux journal through to delivery and scheduled deletion. Compare an administrator, a role with read grants and a visitor with no grant. In Admin V2, filter by status and ID, open **Requested by → Relations → Identities**, then sign out in another tab. Check that the log clears without repeated reads for the previous account.

## Downstream migration

Installations using Admin V2, API logging or custom Startup overrides need the provider migration `0016_purple_tempest` and the seeded `diagnostics-purge-expired` Agent schedule. Use a separate source per installation. Set `DIAGNOSTICS_SOURCE` for production and `PREVIEW_DIAGNOSTICS_SOURCE` for preview to override the hostname defaults. Follow the [deployment guide](tools/deployer/README.md#finding-an-api-error) to grant the collector restricted access, configure delivery and exclude event rows from long-lived backups.

If the earlier PR was deployed, remove the `SPS_` prefix from diagnostic settings, including the preview override and `DIAGNOSTICS_DATABASE_*`. Preserve the source value and restart API and collector together. Update overrides to use named library exports and ordinary private RBAC grants. Keep local examples in Studio. If overriding its build aliases, preserve the UI-only entry points for the log and Subject relations.

Review custom SDK reads, session handling and settings panels. Restart route pagination after upgrading. Custom readers can still send inclusion arrays and should also accept exclusion filters such as `{"exclude":["403"]}`. Before rollout, verify journal rotation and replay, isolation across installations, the 14-day read cutoff and physical deletion on the next scheduled Agent run using synthetic events.

## Notes

Related events are recorded errors with the same request ID. The log does not capture every operation in a request.
