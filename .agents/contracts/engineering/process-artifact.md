# Process Artifact Contract

## Purpose

The process file helps the next agent resume an issue through review. Keep
the current phase, decisions, unresolved checks and the cause of each
substantive incident here. Link to the ticket, research, plan and handoff
instead of repeating them. All seven categories in `thoughts/shared` are
working material. [Closing an issue](#closing-an-issue) determines what survives.

## Path

Resolve `THOUGHTS_LAYER` using the [artifact namespace](repository-context.md#artifact-namespace). Use:

`thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`

Before the GitHub issue number exists during `core/00-create`, a temporary file may be created as:

`thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{TEMP_IDENTIFIER}.md`

Rename it within the same layer to `ISSUE-{NUMBER}.md` once the issue number is known. The `repository` metadata field retains the short GitHub repository name.

## Required Structure

```markdown
---
issue_number: ISSUE_NUMBER
issue_title: "Issue Title"
repository: REPO_NAME
created_at: YYYY-MM-DDTHH:MM:SSZ
last_updated: YYYY-MM-DDTHH:MM:SSZ
status: active
current_phase: create | research | plan | implement | complete
---

# Process Log: ISSUE-{NUMBER} - Issue Title

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: not_started | in_progress | completed
- Research: not_started | in_progress | completed
- Plan: not_started | in_progress | completed
- Implement: not_started | in_progress | completed
- Current phase: <phase>
- Next step: <short instruction>

## Phase Notes

### Create

- Summary:
- Outputs:
- Notes:

### Research

- Summary:
- Outputs:
- Notes:

### Plan

- Summary:
- Outputs:
- Notes:

### Implement

- Summary:
- Outputs:
- Notes:

## Incident Log

> Record only substantive incidents: debugging sessions, wrong assumptions, tool friction, helper failures, workflow gaps, or repeated recoveries.

<!-- incident-count: 0 -->

### Incident N — [Short title]

- **Phase**: Create | Research | Plan | Implement
- **Occurrences**: 1
- **Symptom**: [Observable problem]
- **Root Cause**: [What actually caused it]
- **Fix**: [What resolved it]
- **Preventive Action**: [What future agents should do differently]
- **References**: [Relevant files, artifacts, commands, commits]

## Reusable Learnings

- [Portable rule, helper idea, workflow note, or guardrail worth reusing]
```

## Recording Rules

1. Record an incident only after the agent understands the root cause or has a high-confidence mitigation.
2. If the same root cause appears again, increment `Occurrences` instead of creating a duplicate incident.
3. Keep the file concise and cumulative; do not paste large logs.
4. Every core phase must:
   - read the process file if it exists;
   - update its phase status;
   - append a short phase summary before exit;
   - record substantive incidents discovered in that phase.
5. Record an incident once. The handoff tracks progress and links to the
   incident here. Keep existing handoff notes available through review.
6. Link from maintained documents to the owning source. For historical
   evidence use a stable PR or commit URL. A relative path into another
   issue's scratch files breaks when that issue closes. Share only the
   evidence a reviewer needs and keep raw runs out of the commit.

## What to keep

Before submitting the implementation, ask what a future maintainer could
get wrong after reading today's code, tests and documentation. Verify the
answer against the implementation. Recheck it after review changes.

- If a decision still matters, explain the constraint, why the chosen
  behavior satisfies it and how to verify it. Use the existing module or
  entity README, engineering contract or operator guide that owns it.
- Put a repeatable agent procedure in its canonical workflow or role under
  `.agents/`. Both providers follow that source. Keep project specifics in
  the owning project. Preserve upgrade actions in the
  [downstream instructions](downstream-migrations.md).
- If a regression test already explains the behavior, a rule already exists,
  or a one-time design or business change has no lasting rationale, write
  nothing extra. Check why an incident recurs before adding a rule.

Include necessary updates in the reviewed change. A missing decision found
later belongs in the cleanup diff or a follow-up. Keep its source until the
replacement is verified. Avoid a second archive, an issue digest or a report
per closure.

## Closing an issue

During [PR acceptance](../../workflows/engineering/core/30-implement.md#post-merge-cleanup),
reconcile each merged PR with its issues, Project and branches. Repeat
the checks when auditing older merges. An audit alone is read-only.

- Fetch the intended base. Verify the merge commit in its history and
  check the PR's closing links in the same repository. A mention, a shared
  number or a merge into an intermediate branch cannot establish completion.
- For each delivered issue, check for a reopening, unfinished scope or an
  active follow-up on that issue. Resolve conflicting evidence first.
  Close as completed any issue still open solely because automatic closure
  failed. Even if GitHub already closed it, check the configured Project
  with `.claude/helpers/get_issue_status.sh ISSUE_NUMBER`. For a confirmed
  missing item, run `.claude/helpers/add_issue_to_project.sh ISSUE_NUMBER`.
  If the status differs from `Done`, run
  `.claude/helpers/update_issue_status.sh ISSUE_NUMBER Done`. Read back
  both `state` and `stateReason` on the issue and run the status helper
  again. Require `CLOSED`, `COMPLETED` and `Done` before cleanup.
- Retire the merged task branch locally and on the remote. Check each tip
  independently against the fetched base. Keep any tip with commits absent
  from the base, including after a squash or rebase. Keep deployment and
  other long-lived branches, branches used by open PRs and active checkouts.
  Switch a clean task checkout to the up-to-date base before local
  deletion. If the base branch is in use elsewhere, detach HEAD at its
  fetched tip in the current directory and leave the other checkout intact.
  Require the exact verified remote SHA on deletion and verify the result.
  If the branch moved, stop and inspect the new commits.

Review the working files separately.

1. Keep the working set through `Code Review`. At handoff for closure,
   recheck [what to keep](#what-to-keep) against the reviewed revision.
   A status lookup or change alone never deletes files.
2. Before cleanup, resolve the [repository and layer](repository-context.md#artifact-namespace).
   Confirm the issue is closed as completed, the configured Project reports
   `Done` via `.claude/helpers/get_issue_status.sh`, and the linked PR was
   merged into the intended base. Verify the merged revision in that base.
   Check the actual issue and PR links in the selected repository. Their
   numbers are independent. If the task reopened, another PR is active or
   evidence conflicts, keep the affected records. If a check fails or access
   is unavailable, report the missing evidence and leave those files in place.
3. Inventory the issue's tickets, research, plans, processes, handoffs,
   retrospectives and PR descriptions, including attachments and earlier
   filenames. Match exact IDs and confirm ownership from contents and Git
   history. Compare saved PR bodies with GitHub. Resolve unpublished changes
   first. Keep shared PRs and evidence until every consumer is accounted for.
   Keep the shared template, other layers, personal files and unrelated work.
4. Preview exact paths, reasons, destination links and a recoverable Git
   revision. Check the index, working tree and untracked files. Preserve
   local edits and records without a verified copy. Find incoming references
   in retained documents, tools, tests and data, including relative links,
   images, `plan_file` and line references. Repoint live dependencies to
   their maintained source. Use a commit permalink for historical evidence.
   Leave unresolved files in place and explain why.
5. Start from the latest fetched base. Within authorized cleanup scope,
   remove only the reviewed paths from the active layer. Never delete by
   age, wildcard or directory. Recheck ownership, status and file contents
   before removal.
   Verify surviving links, affected tests, `npm run check:thoughts` and
   the scoped staged diff with `npm run check:thoughts -- --staged`. The
   path checker cannot verify closure, links or knowledge transfer. Follow
   the [commit workflow](../../workflows/engineering/utilities/commit.md).
6. After a merge into `main`, push the separate cleanup commit directly
   to `main` as a fast-forward.
   Do not open a cleanup PR. If `main` advances, fetch it and recheck the
   affected files and references before retrying. If branch protection
   blocks the push, keep the commit and report the restriction.
   Verify the commit on the remote. A second pass should find no further
   work for those paths. Recover a specific file with
   `git show REVISION:PATH` before restoring it.

For older imports, cancelled work or local work without a linked PR, review
the evidence and scope separately. Establish completion and ownership before
including it in an explicitly authorized batch. A missing record is never
proof that work finished. Preserve history in Git and GitHub.
