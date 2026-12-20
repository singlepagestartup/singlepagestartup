---
issue_number: 267
repository: singlepagestartup
issue_title: "Namespace PR description artifacts by repository"
start_date: 2026-12-20T15:10:24Z
plan_file: thoughts/shared/plans/singlepage/ISSUE-267.md
status: in_progress
---

# Implementation Progress: ISSUE-267 - Separate framework and project documents

**Started**: 2026-12-20
**Plan**: `thoughts/shared/plans/singlepage/ISSUE-267.md`

## Phase Progress

### Phase 1: Owner and GitHub target

- [x] Started: 2026-12-20T15:10:24Z
- [x] Completed: 2026-12-20T15:23:03Z
- [x] Automated verification: 10 path tests, 3 Studio output tests and 5 GitHub reconciliation tests passed.

**Notes**: The path command uses the Studio mapping and refuses mismatched full identities before document access. GitHub keeps its own target.

### Phase 2: Workflow readers and writers

- [x] Started: 2026-12-20T15:13:50Z
- [x] Completed: 2026-12-20T15:23:04Z
- [x] Automated verification: 15 Project tests passed. No new editorial or duplicate findings.

**Notes**: A local exercise with a stub publisher covered all seven categories, two writes to a same-numbered PR and cleanup. The child started with the shared template and the framework documents stayed intact.

### Phase 3: Archive, links and downstream instructions

- [x] Started: 2026-12-20T15:13:50Z
- [x] Completed: 2026-12-20T15:23:04Z
- [x] Automated verification: The local link audit, content checks and six Git merge cases passed.

**Notes**: The working archive includes 834 tracked records plus 18 local additions. The publication candidate starts at d8e79e68fe and excludes concurrent work. The original template and binary files are unchanged. The local TSV has 2,184 working targets.

### Phase 4: Checks for new and inherited paths

- [x] Started: 2026-12-20T15:16:07Z
- [x] Completed: 2026-12-20T15:23:04Z
- [x] Automated verification: 10 checker tests, 4 placement tests, type checking and lint passed.

**Notes**: The hook and PR comparison agree on invalid staged paths. A clean upstream rename with child text fails the ownership check until both records are restored. GitHub Actions has not run on a published PR.

## Incident Log

<!-- incident-count: 3 -->

### Incident 1 — The working archive includes other issues

- **Occurrences**: 1
- **Stage**: Phase 3 — Archive migration
- **Symptom**: Local main includes four documents from #240 missing on the remote. The active branch also has uncommitted changes to workflows, package scripts and issue files.
- **Root Cause**: Other work is in progress in this directory.
- **Fix**: Preserved a backup, moved the working files by path and built a separate Git index against the remote base. Used the base versions for unrelated content and checked the before and after inventories.
- **Reusable Pattern**: Keep the working inventory distinct from the PR diff. Compare both pre-sync sources and check staged issue content independently of unrelated edits.

### Incident 2 — A direct Project write skipped the local checks

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: The item-add helper accepted an issue URL with a different number. It could also skip conflicting Project metadata in the ticket.
- **Root Cause**: The helper checked a repository prefix and did not invoke the shared validation used for lookup.
- **Fix**: Check the full issue URL and both local documents before either mutation route. A stub confirmed zero calls on a mismatch and one add on a valid request.
- **Reusable Pattern**: Exercise the write entry point as well as read and status lookups.
- **References**: `.claude/helpers/add_issue_to_project.sh`, `tools/singlepagestartup/github/project-item.test.mjs`.

### Incident 3 — Earlier framework imports could lack ancestry evidence

- **Occurrences**: 1
- **Stage**: Phase 4
- **Symptom**: A child can import a document by cherry-pick before the upstream branch advances. Neither the common ancestor nor the latest upstream file proves that import.
- **Root Cause**: The first check considered only those two revisions.
- **Fix**: Check an exact path, mode and before-and-after Git object change on the trusted source branch for unresolved files. A test covers import, deletion and rejection of a project edit.
- **Reusable Pattern**: Keep source evidence for older integrations. An arbitrary historic file at a different path cannot establish ownership.
- **References**: `tools/agents/thoughts/check.ts`, `tools/agents/thoughts/check.test.ts`.

## Summary

### Changes Made

- The shared path helper, Project validation, archive, CLI checks and workflow instructions use the active layer. [Upgrade instructions](../../../../.agents/contracts/engineering/downstream-migrations.md#engineering-documents-in-thoughtsshared) cover preparation and recovery after integration.
- The scoped suite passed 47 tests. The repository audits still report three editorial failures, 11 duplicated instructions and unrelated SDK import violations. No SDK imports changed. Manual review and publication remain pending.

### Pull Request

- [ ] PR created: —
- [ ] PR number: —

### Final Status

- [ ] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

---

**Last updated**: 2026-12-20T15:25:54Z
