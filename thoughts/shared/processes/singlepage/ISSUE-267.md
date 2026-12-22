---
issue_number: 267
issue_title: "Namespace PR description artifacts by repository"
repository: singlepagestartup
created_at: 2026-09-19T00:00:00Z
last_updated: 2026-12-22T15:09:36Z
status: active
current_phase: complete
---

# Process Log: ISSUE-267 - Namespace PR description artifacts by repository

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge of [PR #550](https://github.com/singlepagestartup/singlepagestartup/pull/550).

## Phase Notes

### Create

- Summary: Raised while reviewing PR #259. The owner noticed that its recorded
  description landed at `thoughts/shared/prs/259_description.md` with no project
  segment, and that a downstream project reaching PR #259 would collide with it.
- Outputs: `thoughts/shared/tickets/singlepage/ISSUE-267.md`, GitHub issue https://github.com/singlepagestartup/singlepagestartup/issues/267 (status: Research Needed)
- Notes: The September audit counted 27 descriptions, three plans and 17 PR path references in 11 files. It also identified the example in `create_worktree.md:19` and excluded the shared template `thoughts/shared/pr_description.md`.

### Research

- Summary: The shared PR workflow reads, writes and publishes a file keyed only by number. At `b50d7d1d3c`, 84 PR descriptions and four plans sit outside a repository directory. The inventory includes 125 lines pointing to existing files and three relative links inside the descriptions.
- Outputs: [Research for #267](../../research/singlepage/ISSUE-267.md) and [the verified issue comment](https://github.com/singlepagestartup/singlepagestartup/issues/267#issuecomment-7883807538). The research review is complete.
- Notes: All 84 numbers matched SPS pull requests. In five temporary Git merge scenarios, one clean merge placed a child edit in the SPS directory. No child repository was modified. The 14 existing Project lookup and file placement tests passed. The repository SDK audit reported 4,580 naming violations in unchanged sources. The baseline has no `check:record-attributes` script.

### Plan

- Summary: The four phases cover owner selection, all seven workflow categories, archive and link migration, and automated checks. The agreed paths are `thoughts/shared/<category>/singlepage/` for the framework and `thoughts/shared/<category>/startup/` for the current child. GitHub keeps its repository identity. Matching issue numbers have separate histories.
- Outputs: [Implementation plan](../../plans/singlepage/ISSUE-267.md) and [full plan on GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/267#issuecomment-7888980700). The published text was read back and verified. The plan moved with the archive to the framework layer.
- The dry run covered 834 tracked records and the shared template. A local file referenced by the audit might belong to another task. Check ownership before adding it.

### Implement

- [PR #550](https://github.com/singlepagestartup/singlepagestartup/pull/550) is ready for review. [Issue #267](https://github.com/singlepagestartup/singlepagestartup/issues/267#issuecomment-7891663513) is in `Code Review`.
- The [handoff](../../handoffs/singlepage/ISSUE-267-progress.md) covers the four phases. The [saved PR description](../../prs/singlepage/550_description.md) includes the [upgrade instructions](../../../../.agents/contracts/engineering/downstream-migrations.md#engineering-documents-in-thoughtsshared) for child projects.
- Merged `origin/main` at `b42bf31940` after #572. The editor from #553 and final #240 test layout are in the base. Scenario discovery uses the project and issue. Engineering records use the Studio layer.
- Updated 28 links to moved operations and pinned 87 line references to verified revisions. Preserved the original coordinates and decisions in the #240 audit.
- The [closure rules](../../../../.agents/contracts/engineering/process-artifact.md#closing-an-issue) apply to all seven categories after review. The archive remains available during review.

## Incident Log

<!-- incident-count: 9 -->

### Incident 1 — Missing checkout configuration

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: Project helpers could not load the configuration in the original issue-233 worktree. Its shell guard also blocked the sourcing command.
- **Root Cause**: Git omits ignored environment files when creating a worktree.
- **Fix**: The create session supplied the existing configuration and used the repository wrappers. The issue-267 checkout uses an ignored link to the current project configuration.
- **Preventive Action**: Check which configuration the loader sees and confirm the resolved target before using Project helpers.
- **References**: `.claude/helpers/load_config.sh:27–45,57–68`. The current path is `.agents/.env`, with `.claude/.env` as a fallback.

### Incident 2 — The ticket inventory predates the current tree

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The ticket counts, line numbers and worktree example do not describe the research baseline.
- **Root Cause**: New descriptions, a fourth plan and the local #240 audit changed the inventory. Commit `7a30f53ecf` removed the cited workflow.
- **Fix**: Counted tracked files and resolved references on `b50d7d1d3c`. Compared them with `fe28cb14e3`, which lacks the 65 TSV references.
- **Preventive Action**: Pin the target revision and count Markdown links, table cells and outgoing relative links separately.
- **References**: [December triage](../../research/singlepage/2026-12-18-issue-triage.md), [#267 inventory](../../research/singlepage/ISSUE-267.md).

### Incident 3 — A child shell can resolve a different repository

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: With a non-exported `TARGET_REPO=demo/override`, the current shell returned `override` while the name wrapper returned `singlepagestartup`.
- **Root Cause**: The wrapper resolves again without loading the local configuration. In that process, `origin` precedes the exported `GH_REPO`.
- **Fix**: Used the full and short names from the same configured shell for the research preflight. The helpers are unchanged.
- **Preventive Action**: Compare the selected GitHub repository and local namespace in the same execution context.
- **References**: `.claude/helpers/repo_context.sh:63–107`, `.claude/helpers/get_repo_name.sh:6–11`, `.agents/.env.example:21`.

### Incident 4 — A GitHub timeout looked like a missing status

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The update helper reported a TLS handshake timeout followed by `Status 'Research in Review' not found in project`.
- **Root Cause**: The GitHub request for Project fields timed out before the helper could resolve the status option.
- **Fix**: Read the current status, confirmed it was still `Research in Progress`, repeated only the status update and verified `Research in Review`. The issue has one research comment.
- **Preventive Action**: Check the first error and read back the current state before retrying a write.
- **References**: `.claude/helpers/update_issue_status.sh`, `.claude/helpers/gh_retry.sh`, `.claude/helpers/get_issue_status.sh`.

### Incident 5 — The ticket assumed a repository folder

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The first proposal would put PRs in `prs/singlepagestartup/` and leave six categories on the repository-name rule.
- **Root Cause**: The February split by short name omitted PR descriptions. The separate Studio layer configuration arrived in August. The existing engineering contract still uses the short name.
- **Fix**: Verified the history, clarified ownership with the operator and repeated the migration experiment on all 834 tracked artifacts at `bd72383cf3`. The updated scope uses `singlepage` for the framework and `startup` for the current child repository.
- **Preventive Action**: Test each workflow with duplicate numbers across layers. Check publication against the full repository name and compare both pre-merge texts.
- **References**: `18ced42ef2`, `aa28801d95`, `.agents/contracts/engineering/repository-context.md:51`, `.agents/contracts/inheritance.md:33–45`, [expanded research](../../research/singlepage/ISSUE-267.md).

### Incident 6 — The working archive includes other issues

- **Occurrences**: 1
- **Phase**: Implement
- **Symptom**: Local main includes four documents from #240 missing on the remote. The active branch also has uncommitted changes to workflows, package scripts and issue files.
- **Root Cause**: Other work is in progress in this directory.
- **Fix**: Preserved a backup, moved the working files by path and built a separate Git index against the remote base. Used the base versions for unrelated content and checked the before and after inventories.
- **Preventive Action**: Keep the working inventory distinct from the PR diff. Compare both pre-sync sources and check staged issue content independently of unrelated edits.
- **References**: `bd72383cf3`, `d8e79e68fe`, [migration evidence](../../handoffs/singlepage/ISSUE-267-progress.md).

### Incident 7 — A direct Project write skipped the local checks

- **Occurrences**: 1
- **Phase**: Implement
- **Symptom**: The item-add helper accepted an issue URL with a different number. It could also skip conflicting Project metadata in the ticket.
- **Root Cause**: The helper checked a repository prefix and did not invoke the shared validation used for lookup.
- **Fix**: Check the full issue URL and both local documents before either mutation route. A stub confirmed zero calls on a mismatch and one add on a valid request.
- **Preventive Action**: Exercise the write entry point as well as read and status lookups.
- **References**: `.claude/helpers/add_issue_to_project.sh`, `tools/singlepagestartup/github/project-item.test.mjs`.

### Incident 8 — Earlier framework imports could lack ancestry evidence

- **Occurrences**: 1
- **Phase**: Implement
- **Symptom**: A child can import a document by cherry-pick before the upstream branch advances. Neither the common ancestor nor the latest upstream file proves that import.
- **Root Cause**: The first check considered only those two revisions.
- **Fix**: Check an exact path, mode and before-and-after Git object change on the trusted source branch for unresolved files. A test covers import, deletion and rejection of a project edit.
- **Preventive Action**: Keep source evidence for older integrations. An arbitrary historic file at a different path cannot establish ownership.
- **References**: `tools/agents/thoughts/check.ts`, `tools/agents/thoughts/check.test.ts`.

### Incident 9 — Committed changes still appeared in the working directory

- **Occurrences**: 1
- **Phase**: Implement
- **Symptom**: The editor branch showed local copies of both the merged editor and the document migration.
- **Root Cause**: Both PRs used separate branch tips while the working directory stayed on the earlier branch.
- **Fix**: Compared file contents with both PRs, preserved local drafts and switched to the task branch that already includes the editor.
- **Preventive Action**: Check the active branch and remaining paths before and after each commit.
- **References**: [Commit workflow](../../../../.agents/workflows/engineering/utilities/commit.md)

## Reusable Learnings

- An upstream rename can carry a child edit into the upstream directory without a Git conflict. Compare both pre-merge versions when ownership is uncertain.
- A saved PR description can differ from its current GitHub body. Preserve the local text when tracing the archive.
