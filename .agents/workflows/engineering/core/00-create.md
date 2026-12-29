---
description: Create new issue with local documentation and GitHub issue
---

# Create Issue

You create a new development issue with local documentation and GitHub issue creation.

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

## Status Gate

**Entry**: None (can be run anytime for new issues)

## Process

1. **Gather information**:

   - Ask user for issue title
   - Ask for problem description
   - Ask for priority (high/medium/low)
   - Ask for size label (xs/small/medium/large)
   - Ask for issue type (feature/bug/refactoring/research)

2. **Create local ticket file**:

   - For independently grantable user actions, identify the resources and
     give an example of a caller allowed one action and denied another.
     Follow [One action, one route, one Permission](../../../contracts/engineering/backend-code-style.md#one-action-one-route-one-permission).
   - Determine a TEMP_IDENTIFIER (kebab-case from title, e.g., `auth-login-fix`)
   - Save to `thoughts/shared/tickets/THOUGHTS_LAYER/ISSUE-{TEMP_IDENTIFIER}.md`
   - Create a matching temporary process file at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{TEMP_IDENTIFIER}.md`
   - Follow the structure in `.agents/contracts/engineering/process-artifact.md`
   - Format: Use the standard ticket structure below

   ```markdown
   ---
   repository: REPO_NAME
   issue_number: (not in GitHub yet)
   status: Triage
   created: YYYY-MM-DD
   ---

   # Issue: [title]

   ## Metadata

   **URL**: (local issue, not in GitHub yet)
   **Status**: Triage
   **Created**: YYYY-MM-DD
   **Priority**: [priority]
   **Size**: [size]

   ---

   ## Problem to Solve

   [Detailed description of the problem]

   ## Key Details

   - [Bullet points of important details]

   ## Implementation Notes

   [Any implementation hints or constraints]
   ```

3. **Create GitHub issue** (ask user to confirm first):

   - Run the GitHub/project sequence inside a single `bash` shell. The repo may default to `zsh`, but this workflow sources `.claude/helpers/load_config.sh` and must keep the exported config in the same shell context:
     ```bash
     bash -lc '
     set -euo pipefail
     source .claude/helpers/load_config.sh
     # gh issue/project commands go here
     '
     ```
   - Prefer the shared helper `.claude/helpers/create_issue_with_project.sh` so issue creation, URL/number validation, project assignment, and status updates fail fast as one unit.
   - If creation or Project sync is interrupted, [check for partial success](../github.md#recovering-interrupted-issue-creation) before retrying.
   - Preferred helper-based sequence:
     ```bash
     bash -lc '
     set -euo pipefail
     ISSUE_BODY_FILE="$(mktemp)"
     cat > "$ISSUE_BODY_FILE" <<'EOF'
     [Issue description markdown]
     EOF
     .claude/helpers/create_issue_with_project.sh \
       "..." \
       "$ISSUE_BODY_FILE" \
       "[size]" \
       "Triage" \
       "Research Needed"
     rm -f "$ISSUE_BODY_FILE"
     '
     ```
   - If the helper cannot be used, create issue via a fail-fast guarded manual sequence:
     ```bash
     set -euo pipefail
     ISSUE_BODY_FILE="$(mktemp)"
     cat > "$ISSUE_BODY_FILE" <<'EOF'
     [Issue description markdown]
     EOF
     ISSUE_URL="$(gh issue create --repo "$REPO_FULL_NAME" --title "..." --body-file "$ISSUE_BODY_FILE" --label "size:[size]")"
     rm -f "$ISSUE_BODY_FILE"
     ISSUE_NUMBER="${ISSUE_URL##*/}"
     if [ -z "$ISSUE_URL" ] || [ -z "$ISSUE_NUMBER" ]; then
       echo "Error: Issue creation failed before project/status sync" >&2
       exit 1
     fi
     ```
   - Add to GitHub Project via helper (uses `.agents/.env` owner and GraphQL fallback):
     ```bash
     .claude/helpers/add_issue_to_project.sh ISSUE_NUMBER ISSUE_URL
     ```
   - Set initial status to "Triage":
     ```bash
     .claude/helpers/update_issue_status.sh ISSUE_NUMBER "Triage"
     ```
   - Update local ticket file with GitHub URL and issue number (both in `## Metadata` and in the frontmatter `issue_number`)
   - Update the process file with:
     - `issue_number`;
     - `current_phase: create`;
     - `Create: completed`;
     - `Research: not_started`;
     - outputs/notes for the created ticket + GitHub issue;
     - any substantive incidents encountered during creation (for example network escalation, helper failure, or project-status mismatch) using the process artifact contract
   - In the resolved layer, rename the local ticket file from `ISSUE-{TEMP_IDENTIFIER}.md` to `ISSUE-{ISSUE_NUMBER}.md` (e.g., `ISSUE-145.md`)
   - In the same layer, rename the process file from `ISSUE-{TEMP_IDENTIFIER}.md` to `ISSUE-{ISSUE_NUMBER}.md`

4. **Update status to "Research Needed"**:

   - Run `.claude/helpers/update_issue_status.sh ISSUE_NUMBER "Research Needed"` if the helper-based sequence above did not already perform that final transition.
   - This signals the issue is ready for the `research` phase
   - Update the process file `Next step` to indicate `core/10-research`

## Exit

- [ ] Local ticket file created at `thoughts/shared/tickets/THOUGHTS_LAYER/ISSUE-{ISSUE_NUMBER}.md`
- [ ] Process file created at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{ISSUE_NUMBER}.md`
- [ ] GitHub issue created (or user declined)
- [ ] Status updated to "Research Needed" in GitHub Project

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
