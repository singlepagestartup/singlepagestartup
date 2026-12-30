---
description: Implement an approved plan or merge a reviewed PR into main and close its linked issues on request.
---

# Implement Plan

Implement the approved plan in phases and track progress through `Code Review`.
When the user asks to accept or merge an existing PR into `main`, complete
the repository preflight and go directly to [Post-Merge Cleanup](#post-merge-cleanup).
The implementation entry gate applies only to starting or resuming development.

## Repository / Project Preflight

Follow the [repository context contract](../../../contracts/engineering/repository-context.md#artifact-namespace).

Use:

```bash
source .claude/helpers/load_config.sh || exit 1
REPO_NAME="$TARGET_REPO_NAME"
REPO_FULL_NAME="$TARGET_REPO_FULL_NAME"
THOUGHTS_LAYER="$(bun --no-env-file tools/agents/thoughts/index.ts layer --repo "$TARGET_REPO_FULL_NAME")" || exit 1
```

Use `path` for artifact I/O, substituting `THOUGHTS_LAYER` in examples.

## Knowledge Preflight

Follow `.agents/contracts/engineering/knowledge-first.md`: the plan, research document, and process log already contain the verified context for this issue. Navigate by their `file:line` references instead of re-searching the codebase; check the incident logs before debugging anything; investigate from scratch only where the plan turns out to mismatch reality (and record that mismatch as an incident).

## Placement Preflight

Follow `.agents/contracts/engineering/code-placement.md`: before creating any file, name what kind of thing it is and put it where that kind already lives. List the target directory and check the siblings are the same kind; search for an existing home before making a new one. Do not add a layer, a top-level directory or a shared package to fit a change — where nothing fits, raise it and wait rather than inventing a seam.

Apply the [backend implementation contract](../../../contracts/engineering/backend-code-style.md).
Implement the approved access matrix and verify each route against [Management by relationship, reading by audience](../../../contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience).

For user actions, follow [One action, one route, one Permission](../../../contracts/engineering/backend-code-style.md#one-action-one-route-one-permission).
Trace a sibling action and follow its [handler and service structure](../../../contracts/engineering/backend-code-style.md#follow-the-existing-action-structure).
Check the mounted routes and middleware through the effective SDK. Apply
[ownership and purchased access](../../../contracts/engineering/backend-code-style.md#ownership-and-purchased-access).
Follow active relationships for management. Keep subscription roles separate.
Exercise a denied request and [revalidation in the frontend](../../../contracts/engineering/frontend-components.md#client-state-cache-and-realtime).
Run the [permission and override scenarios](../../../contracts/engineering/testing.md#subject-action-permissions).

For changes to an MCP operation or the API it calls, follow the [MCP development contract](../../../contracts/engineering/mcp.md) for registration placement, SDK calls and client verification.

When revising a feature, apply the [migration baseline](../../../contracts/engineering/backend-code-style.md#migration-baseline)
before adding a migration or compatibility path. Recheck the final diff against
the target branch after review changes.

## Status Gate

For frontend work, apply the [component contract](../../../contracts/engineering/frontend-components.md)
before editing a variant. For Page, Layout or Widget changes, check
[Page landmarks](../../../contracts/engineering/frontend-components.md#page-landmarks)
in Studio and in the hydrated Host page.

**Implementation entry**: Issue must be in "Ready for Dev" or "In Dev" status (the latter allows resuming an interrupted session)

```bash
CURRENT_STATUS=$(.claude/helpers/get_issue_status.sh ISSUE_NUMBER)

if [[ "$CURRENT_STATUS" != "Ready for Dev" && "$CURRENT_STATUS" != "In Dev" ]]; then
  echo "❌ Cannot proceed: Issue #$ISSUE_NUMBER has status '$CURRENT_STATUS'"
  echo "This command requires status: 'Ready for Dev' or 'In Dev'"
  exit 1
fi
```

**HARD GATE — no exceptions.** Do NOT proceed if the status check fails, even if the user explicitly invoked this command. The status gate exists to prevent implementing unreviewed plans. If the status is wrong, stop immediately and tell the user which status is required and how to advance the issue.

Before coding a cross-model operation, trace it through each effective
service and identify which decisions Startup can override. Keep the
[service boundaries](../../../contracts/engineering/backend-code-style.md#service-and-repository-boundaries)
in the implementation and its tests. Write fixed variant keys as strings.
For role or file access, test an assigned user, an unrelated user, a renamed
role and a revoked assignment. For new uniqueness rules, identify the
single-record consumer and verify archival and restoration.

## Process

1. **Update status to "In Dev"**:

   ```bash
   .claude/helpers/update_issue_status.sh ISSUE_NUMBER "In Dev"
   ```

2. **Resolve issue, read ticket and plan**:

   - Check for process file at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
   - If it exists, read it completely before implementation
   - If it does not exist, create it using `.agents/contracts/engineering/process-artifact.md`
   - Read `thoughts/shared/tickets/THOUGHTS_LAYER/ISSUE-{NUMBER}.md` completely (if exists)
   - Find the implementation plan under `thoughts/shared/plans/THOUGHTS_LAYER/`, using a path from issue comments only if it is in that directory and belongs to this issue.
   - If no plan exists, move the issue back to "Ready for Plan" and EXIT:
     ```bash
     COMMENT_FILE="$(mktemp)"
     cat > "$COMMENT_FILE" <<'EOF'
     No implementation plan found. Moving back to Ready for Plan.
     EOF
     .claude/helpers/gh_issue_comment.sh ISSUE_NUMBER --body-file "$COMMENT_FILE"
     rm -f "$COMMENT_FILE"
     .claude/helpers/update_issue_status.sh ISSUE_NUMBER "Ready for Plan"
     ```
   - Read the plan document COMPLETELY: `thoughts/shared/plans/THOUGHTS_LAYER/PLAN_FILENAME.md`
   - Check for any existing checkmarks (`- [x]`) indicating previous progress
   - Read all files mentioned in the plan FULLY before starting

3. **Check for existing progress file** (resume detection):

   ```bash
   PROGRESS_FILE="$(bun --no-env-file tools/agents/thoughts/index.ts path handoffs "ISSUE-${ISSUE_NUMBER}-progress.md" --repo "$TARGET_REPO_FULL_NAME")" || exit 1
   ```

   - If file exists and `status: in_progress` → read it, verify `plan_file` points to the selected plan in this layer, identify the last completed phase, continue from the next phase
   - If file does not exist → create it and start from Phase 1 (see progress file format below)
   - Before coding, check the process log and any earlier incidents in the handoff. Share those references with parallel agents.
   - Update the process file:
     - `current_phase: implement`
     - `Implement: in_progress`
     - `Next step: complete implementation and submit PR`

4. **Sync GitHub comments** (before starting any code changes):

   ```bash
   gh issue view ISSUE_NUMBER --repo "$REPO_FULL_NAME" --json comments | jq -r '.comments'
   ```

   Check `<!-- Last synced at: ... -->` marker in the plan file to determine the cutoff date. Read all comments since the plan was last synced.

   - **Significant changes** (new requirements, scope changes, explicit constraints like "please don't do X"): stop and inform the user — the plan needs updating before implementation can proceed. Instruct to re-run `20-plan.md` first.
   - **Clarifications or FYI** (technical hints, pointers to files, confirmations): record in the progress file Notes section and continue without blocking.
   - **No new comments**: proceed immediately.

5. **Create progress file** (if not already existing):

   Create at `PROGRESS_FILE`. Use the actual path of the plan found in step 2 for both plan references:

   ```markdown
   ---
   issue_number: ISSUE_NUMBER
   issue_title: "Issue Title"
   start_date: YYYY-MM-DDTHH:MM:SSZ
   plan_file: thoughts/shared/plans/THOUGHTS_LAYER/PLAN_FILENAME.md
   status: in_progress
   ---

   # Implementation Progress: ISSUE-{NUMBER} - Issue Title

   **Started**: YYYY-MM-DD
   **Plan**: `thoughts/shared/plans/THOUGHTS_LAYER/PLAN_FILENAME.md`

   ## Phase Progress

   ### Phase 1: [Phase Name]

   - [ ] Started: —
   - [ ] Completed: —
   - [ ] Automated verification: —

   **Notes**: —

   [Additional phases from the plan...]

   **Incidents**: [Link to the current issue's process log if relevant]

   ## Summary

   ### Changes Made

   - (populated during implementation)

   ### Pull Request

   - [ ] PR created: —
   - [ ] PR number: —

   ### Final Status

   - [ ] All phases completed
   - [ ] All automated verification passed
   - [ ] Project status verified as Code Review

   ---

   **Last updated**: YYYY-MM-DDTHH:MM:SSZ
   ```

6. **Create a TodoWrite list** to track implementation phases from the plan

7. **Implement each phase** (sequential):

   For each phase N:

   a. Update progress file: mark phase N as started with timestamp

   b. Implement changes per plan:

   - Read all context files mentioned in the phase COMPLETELY
   - Follow the plan's intent while adapting to what you find in the codebase
   - Update checkboxes in the plan file as you complete items using Edit tool
   - If something doesn't match the plan, STOP and communicate clearly:

     ```
     Issue in Phase [N]:
     Expected: [what the plan says]
     Found: [actual situation]
     Why this matters: [explanation]

     How should I proceed?
     ```

   - Record substantive incidents in the [process log](../../../contracts/engineering/process-artifact.md#recording-rules).
     Link from the handoff when the next agent needs the fix.

   c. Collect automated verification from the phase's Success Criteria. Follow
   `AGENTS.md`, "Validation timing and machine resources": run these checks only
   after the requested changes are complete, before a commit or final results
   message. If more phases remain in the current task, leave their checks pending
   and continue implementation without launching them.

   - Relevant type checks
   - Relevant lint targets
   - Relevant tests
   - Other checks specified in the plan
   - Run checks sequentially with resource monitoring; finish fixes before rerunning affected checks

   d. Update verification results (PENDING/PASSED/FAILED) in the handoff.
   For a failure that required investigation, follow step 7b.

   e. **Pause for manual verification** when handing completed work back to the
   user, after the required automated checks pass. Continue without this pause
   when more phases remain in the current authorized task:

   ```
   Phase [N] Complete - Ready for Manual Verification

   Automated verification passed:
   - [List automated checks that passed]

   Please perform the manual verification steps listed in the plan:
   - [List manual verification items from the plan]

   Let me know when manual testing is complete so I can proceed to Phase [N+1].
   ```

   Wait for human confirmation before proceeding to the next phase.
   Do NOT check off manual verification items until confirmed by the user.

   **Exception**: If instructed to execute multiple phases consecutively, skip the pause until the last phase.

   f. Update progress file: mark phase N as completed

   g. **Context limit handoff** — after completing each phase, check whether the conversation context is approaching ~70% of the context window. If it is:

   1. Update the progress file — mark the completed phase, add notes on the current state
   2. Ensure `status: in_progress` in the YAML frontmatter
   3. Stop and inform the user:
      ```
      Context at ~70% — handing off. Progress recorded at:
      thoughts/shared/handoffs/THOUGHTS_LAYER/ISSUE-{NUMBER}-progress.md
      Run /core/next {NUMBER} or /core/30-implement {NUMBER} to continue from Phase N+1.
      ```

Follow [review and verification](../review_pr.md#before-a-commit-and-before-a-pull-request)
before reporting readiness, before each commit and before publishing the
branch for review. Use the [BDD testing convention](../../../../README.md#testing-convention-bdd-required)
to choose behavior tests for every changed journey. Before the Code Review
handoff, [propose browser BDD scenarios in the conversation](../../../../README.md#propose-browser-scenarios-before-code-review)
and distinguish existing coverage from suggested additions.

8. **After all phases complete**:

   Apply [what to keep](../../../contracts/engineering/process-artifact.md#what-to-keep)
   before the final review of the diff. Include any missing rationale where
   maintainers will use it. Keep the issue documents available for review.

   Before step 8a, run the collected pending checks following `AGENTS.md`,
   "Validation timing and machine resources". Record the results and resolve
   failures before committing or reporting completion.

   a. **Create commit**:

   - Read and follow `.agents/workflows/engineering/utilities/commit.md` (read the file and execute its instructions directly — do not use SlashCommand)

   b. **Create PR**:

   - Read and follow `.agents/workflows/engineering/utilities/describe_pr.md` for the PR of this issue branch, with the same repository context (read the file and execute its instructions directly)

   c. **Update progress file**:

   - Record the PR URL in the active layer and share the new document path
     if the issue moved. For a draft, keep the progress file open and the
     issue in `In Dev`. Resume finalization once the PR is ready for review.
     The submission helper rejects drafts.
   - Mark all phases complete
   - Add PR link
   - Add summary of changes
   - Update `status: complete` and `completed_date: CURRENT_DATE` in YAML frontmatter
   - Update the process file:
     - `Implement: completed`
     - `current_phase: complete`
     - implementation phase summary and outputs
     - `Next step: code review / merge`

   d. **Submit PR for code review**:

   ```bash
   .claude/helpers/submit_pr_for_code_review.sh ISSUE_NUMBER PR_NUMBER_OR_URL
   ```

9. **Verify status is "Code Review"**:

   The helper above comments on the issue with the PR link, updates the GitHub Project status to `Code Review`, and rereads the status. Do not finish the implementation phase until it succeeds.

   Stop at review unless the user also asked to merge. In that case, continue
   with [Post-Merge Cleanup](#post-merge-cleanup) after the review checks pass.

## Exit

- [ ] Progress file created/updated at `thoughts/shared/handoffs/THOUGHTS_LAYER/ISSUE-{NUMBER}-progress.md`
- [ ] Process file updated at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
- [ ] All phases implemented and verified (automated + manual)
- [ ] Commit created with descriptive message
- [ ] PR created with comprehensive description
- [ ] Progress file updated with PR link and marked `status: complete`
- [ ] Issue commented with PR link through `submit_pr_for_code_review.sh`
- [ ] Status verified as "Code Review" in GitHub Project

## Post-Merge Cleanup

A request to merge into `main` includes the following steps in the same
task. A review, status inquiry or PR submission alone leaves the PR open
and the working files intact.

1. Resolve the requested PR in `TARGET_REPO_FULL_NAME`. Check its base,
   head SHA, state and `closingIssuesReferences`. Use the closing links
   in this repository to identify the issues. If the PR already merged
   into `main`, resume at step 3 without resubmitting it for review.
2. For an open PR targeting `main`, verify the [reviewed revision](../review_pr.md#before-a-commit-and-before-a-pull-request),
   required checks and outstanding review requests. Confirm `Code Review`
   for linked implementation issues. If one is still in `In Dev`, use
   steps 8d and 9 with the existing PR. Merge only the reviewed head,
   using its SHA as a condition. If it changes, review the new revision first.
3. Confirm that GitHub reports the PR merged into `main`. Fetch `main`
   and verify the merge commit in its history. A queued or blocked PR
   still needs confirmation. Keep its issues and files in place until then.
4. Follow [closing an issue](../../../contracts/engineering/process-artifact.md#closing-an-issue)
   for each delivered issue, including those GitHub closed automatically.
   Verify `COMPLETED` and Project `Done` independently. Check all seven
   categories even if the progress file is missing. Preserve durable
   decisions and historical links before removing files or branch tips.
5. Push any verified cleanup in a separate commit directly to `main`.
   Skip PR submission for this commit. Retire only the merged task branches
   that pass the contract checks. Finish on updated `main` when available.
   Report the merge, issue and Project states, cleanup commit, paths removed,
   and anything retained with the reason. On a retry, perform only missing steps.

## Important Notes

- Plans are your guide, but your judgment matters — follow intent, adapt to reality
- Read all relevant files FULLY before implementing each phase
- Use TodoWrite to track implementation progress
- Never skip manual verification pauses without explicit instruction
- Group related changes together for atomic commits
- If you get stuck: make sure you've read all relevant code, consider if the codebase evolved since the plan was written, present the mismatch clearly
- GitHub markdown comments must use `.claude/helpers/gh_issue_comment.sh` with `--body-file` (or stdin), not inline `--body "..."` when text may include shell-sensitive content

## Studio before libs

Implement in `libs/modules` only what has already been judged in
Storybook. A block that has no Studio projection gets one first, because
separating a design mistake from a data mistake in the running stack is
what this order exists to avoid:
`.agents/workflows/design-to-implementation.md`.

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
