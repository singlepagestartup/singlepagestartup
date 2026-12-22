---
description: Manage GitHub Project issues - create, update, comment, and follow workflow patterns
---

# GitHub Projects - Issue Management

## Project Configuration

**IMPORTANT:**

- `GITHUB_PROJECT_NUMBER` = numeric project ID (e.g., `2`)
- `PROJECT_NODE_ID` = global project ID (e.g., `PVTI_lADO...`) — resolved from GraphQL
- When using `gh project item-edit`, always pass `--project-id "$PROJECT_NODE_ID"`, NOT the numeric number

**Only `GITHUB_PROJECT_NUMBER` is required in `.agents/.env`.** All other IDs are resolved dynamically by name.

At the start of every session, load config and fetch the project structure. Run this inside `bash` when the active shell might be `zsh`, because the helper is sourced and later commands rely on the exported variables remaining in the same shell:

````bash
# Load project config from .env using helper
bash -lc '
source .claude/helpers/load_config.sh

# Helper-exported repo context
GITHUB_REPO="$TARGET_REPO_FULL_NAME"
REPO_NAME="$TARGET_REPO_NAME"

# Use helper-exported owner/type
PROJECT_OWNER="$GITHUB_OWNER"
PROJECT_OWNER_TYPE="$GITHUB_PROJECT_OWNER_TYPE"

# Fetch project structure — resolves all IDs from status names
# Use organization(...) or user(...) depending on PROJECT_OWNER_TYPE
if [ "$PROJECT_OWNER_TYPE" = "organization" ]; then
  PROJECT_DATA=$(gh api graphql -f query='
    query($login: String!, $number: Int!) {
      organization(login: $login) {
        projectV2(number: $number) {
          id
          fields(first: 20) {
            nodes {
              ... on ProjectV2SingleSelectField {
                id
                name
                options { id name }
              }
            }
          }
        }
      }
    }
  ' -f login="$PROJECT_OWNER" -F number="$GITHUB_PROJECT_NUMBER")
  PROJECT_NODE_ID=$(echo "$PROJECT_DATA" | jq -r '.data.organization.projectV2.id')
  STATUS_FIELD_ID=$(echo "$PROJECT_DATA" | jq -r '[.data.organization.projectV2.fields.nodes[] | select(.name == "Status")] | .[0].id')
  PROJECT_FIELDS_PATH=".data.organization.projectV2.fields.nodes"
else
  PROJECT_DATA=$(gh api graphql -f query='
    query($login: String!, $number: Int!) {
      user(login: $login) {
        projectV2(number: $number) {
          id
          fields(first: 20) {
            nodes {
              ... on ProjectV2SingleSelectField {
                id
                name
                options { id name }
              }
            }
          }
        }
      }
    }
  ' -f login="$PROJECT_OWNER" -F number="$GITHUB_PROJECT_NUMBER")
  PROJECT_NODE_ID=$(echo "$PROJECT_DATA" | jq -r '.data.user.projectV2.id')
  STATUS_FIELD_ID=$(echo "$PROJECT_DATA" | jq -r '[.data.user.projectV2.fields.nodes[] | select(.name == "Status")] | .[0].id')
  PROJECT_FIELDS_PATH=".data.user.projectV2.fields.nodes"
fi

To resolve a status name to its UUID (use this whenever you need an `optionId`):

```bash
get_status_id() {
  echo "$PROJECT_DATA" | jq -r "[$PROJECT_FIELDS_PATH[] | select(.name == \"Status\")] | .[0].options[] | select(.name == \"$1\") | .id"
}

# Example:
READY_FOR_DEV_ID=$(get_status_id "Ready for Dev")
'
````

If connectivity fails, restore access before retrying reads. Check the
remote result of any interrupted write before repeating it.

If `GITHUB_PROJECT_NUMBER` is empty, ask the user to fill in `.agents/.env`:

- Personal project: run `gh project list --me`
- Org project: run `gh project list --owner ORG_NAME`

You are tasked with managing GitHub Project issues, including creating issues, updating status fields, adding comments, and following the team's workflow.

## Initial Setup

First, discover the project context:

```bash
# List available projects
gh project list --me

# Or for an org
gh project list --owner OWNER
```

If the project cannot be found, respond:

```
I need access to a GitHub Project. Please ensure `gh` CLI is authenticated and the project exists.
Run `gh project list --me` to see available projects.
```

If found, respond based on the user's request:

### For general requests:

```
I can help you with GitHub Project issues. What would you like to do?
1. Create a new issue from a thoughts document
2. Add a comment to an issue
3. Search for issues by status
4. Update issue status or details
```

Then wait for the user's input.

## Team Workflow & Status Progression

The team follows this workflow (Status is a custom field in the GitHub Project):

1. **Triage** → All new issues start here for initial review
2. **Spec Needed** → More detail is needed — problem to solve and solution outline necessary
3. **Research Needed** → Issue requires investigation before plan can be written
4. **Research in Progress** → Active research/investigation underway
5. **Research in Review** → Research findings under review (optional step)
6. **Ready for Plan** → Research complete, issue needs an implementation plan
7. **Plan in Progress** → Actively writing the implementation plan
8. **Plan in Review** → Plan is written and under discussion
9. **Ready for Dev** → Plan approved, ready for implementation
10. **In Dev** → Active development
11. **Code Review** → PR submitted
12. **Done** → Completed

**Key principle**: Review and alignment happen at the plan stage (not PR stage) to move faster and avoid rework.

## Helper Functions

### Available Helper Scripts

Use these scripts instead of GraphQL queries for simpler operations:

- `.claude/helpers/get_issue_status.sh ISSUE_NUMBER` — Get issue status
- `.claude/helpers/get_project_item_id.sh ISSUE_NUMBER` — Get project item ID for status updates
- `.claude/helpers/update_issue_status.sh ISSUE_NUMBER "NEW_STATUS"` — Update issue status
- `.claude/helpers/add_issue_to_project.sh ISSUE_NUMBER [ISSUE_URL]` — Add issue to project using `.agents/.env` owner/type, with GraphQL fallback
- `.claude/helpers/create_issue_with_project.sh TITLE BODY_FILE SIZE_LABEL [INITIAL_STATUS] [FINAL_STATUS]` — Create an issue, validate the returned URL/number, add it to the project, and apply status transitions as one fail-fast step
- `.claude/helpers/gh_issue_comment.sh ISSUE_NUMBER --body-file PATH` — Safely create/edit issue comments from markdown body files (prevents shell interpolation issues)

### Updating Status Field

Use the helper script for status updates:

```bash
# Update status using helper script
.claude/helpers/update_issue_status.sh ISSUE_NUMBER "Plan in Progress"
```

Available status names:

- Triage
- Spec Needed
- Research Needed
- Research in Progress
- Research in Review
- Ready for Plan
- Plan in Progress
- Plan in Review
- Ready for Dev
- In Dev
- Code Review
- Done

### Listing Issues by Status

```bash
# Via project items
source .claude/helpers/load_config.sh
gh project item-list "$GITHUB_PROJECT_NUMBER" --owner "$GITHUB_PROJECT_CLI_OWNER" --format json | \
  jq --arg repo "$TARGET_REPO_URL" '[.items[] | select((.repository // "") == $repo) | select(.status == "STATUS_NAME")] | sort_by(.priority // 999)'
```

Or via labels:

```bash
gh issue list --repo "$TARGET_REPO_FULL_NAME" --label "status:research-needed" --json number,title,labels,url
```

## Action-Specific Instructions

For operations that use local documents, run the combined GitHub preflight in the [artifact namespace contract](../../contracts/engineering/repository-context.md#artifact-namespace).

### 1. Creating Issues from Thoughts

#### Steps after receiving the request:

1. **Locate and read the thoughts document:**

   - If given a shared artifact path, verify it belongs to the active layer before reading it as the issue source
   - If given a topic/keyword, search the active layer of the relevant `thoughts/shared` categories using `rg`
   - Create a TodoWrite list: Read document → Analyze → Draft issue → Get user input → Create issue

2. **Analyze the document content:**

   - Identify the core problem or feature being discussed
   - Extract key implementation details or technical decisions
   - Note specific code files or areas mentioned
   - Look for action items or next steps

3. **Draft the issue summary:**

   Present a draft to the user:

   ```
   ## Draft GitHub Issue

   **Title**: [Clear, action-oriented title]

   **Description**:
   [2-3 sentence summary of the problem/goal]

   ## Key Details
   - [Bullet points of important details from thoughts]
   - [Technical decisions or constraints]
   - [Any specific requirements]

   ## Implementation Notes (if applicable)
   [Any specific technical approach or steps outlined]

   ## References
   - Source: `thoughts/shared/<category>/THOUGHTS_LAYER/<document>.md`
   - Related code: [any file:line references]

   ---
   Based on the document, this seems to be at the stage of: [ideation/planning/ready to implement]
   ```

4. **Interactive refinement:**

   Ask the user:

   - Does this summary capture the issue accurately?
   - What size label? (xs / small / medium / large)
   - Any additional context to add?

5. **Create the GitHub issue:**

   ```bash
   set -euo pipefail
   ISSUE_BODY_FILE="$(mktemp)"
   cat > "$ISSUE_BODY_FILE" <<'EOF'
   DESCRIPTION
   EOF
   .claude/helpers/create_issue_with_project.sh \
     "TITLE" \
     "$ISSUE_BODY_FILE" \
     "small" \
     "Triage"
   rm -f "$ISSUE_BODY_FILE"
   ```

6. **Add to GitHub Project and set status to Triage:**

   This is handled by `.claude/helpers/create_issue_with_project.sh`. If you cannot use the helper, keep the manual fallback in one `bash -lc` block with `set -euo pipefail` and abort immediately if `gh issue create` does not return a valid issue URL and number.

7. **Post-creation actions:**

   - Show the created issue URL
   - Ask if the user wants to update the original thoughts document with the issue reference
   - If yes, add at the top of the document:
     ```
     ---
     github_issue: [URL]
     created: [date]
     ---
     ```

#### Recovering interrupted issue creation

GitHub can create an issue before its Project item appears in search.
Replaying the creation helper can create a duplicate. Verify the returned
URL in the target repository. If the URL is missing, match recent issues
by author, title, time and body. Resolve ambiguity before retrying.
For an existing issue, check membership with `get_project_item_id.sh`,
then retry only the missing Project step. Confirm the final status with
`get_issue_status.sh`. A failed lookup alone cannot establish absence.

### 2. Adding Comments to Existing Issues

When the user wants to add a comment to an issue:

1. **Determine which issue** from the conversation context or ask
2. **Format comments for clarity:**

   - Keep concise (~10 lines) unless more is needed
   - Focus on key insight, not just what was done
   - Include relevant file references with backticks

3. **Comment structure example:**

   ```markdown
   Implemented retry logic in webhook handler to address rate limit issues.

   Key insight: The 429 responses were clustered during batch operations,
   so exponential backoff alone wasn't sufficient — added request queuing.

   Files updated:

   - `apps/api/src/webhooks/handler.ts`
   - `thoughts/shared/research/THOUGHTS_LAYER/rate_limit_analysis.md`
   ```

4. **Add the comment:**

   ```bash
   COMMENT_FILE="$(mktemp)"
   cat > "$COMMENT_FILE" <<'EOF'
   COMMENT_BODY
   EOF
   .claude/helpers/gh_issue_comment.sh ISSUE_NUMBER --body-file "$COMMENT_FILE"
   rm -f "$COMMENT_FILE"
   ```

### 3. Searching for Issues by Status

```bash
# Via project items
source .claude/helpers/load_config.sh
gh project item-list "$GITHUB_PROJECT_NUMBER" --owner "$GITHUB_PROJECT_CLI_OWNER" --format json | \
  jq --arg repo "$TARGET_REPO_URL" '[.items[] | select((.repository // "") == $repo) | select(.status == "Research Needed")]'

# Via labels (if using label-based status)
gh issue list --repo "$TARGET_REPO_FULL_NAME" --label "status:research-needed" --json number,title,url,labels
```

### 4. Updating Issue Status

For an agent-led handoff from `Code Review` to `Done`, follow
[closing an issue](../../contracts/engineering/process-artifact.md#closing-an-issue).
Recheck the reviewed decisions before closure. After the status update,
verify the Project and the actual issue and PR states, then report the
cleanup result or pending paths. A request to change only the status
leaves the working files intact.

```bash
# Update status field in GitHub Project (use helper script)
# With correct optionId for the target status
.claude/helpers/update_issue_status.sh ISSUE_NUMBER "Ready for Plan"
```

Use existing issue or PR links when they already explain the transition.

### 5. Fetching Issue into Thoughts

To save an issue for reference as readable Markdown:

```bash
source .claude/helpers/load_config.sh || exit 1
REPO_NAME="$TARGET_REPO_NAME"
REPO_FULL_NAME="$TARGET_REPO_FULL_NAME"
TICKET_FILE="$(bun --no-env-file tools/agents/thoughts/index.ts path tickets "ISSUE-${ISSUE_NUMBER}.md" --repo "$TARGET_REPO_FULL_NAME")" || exit 1
```

Fetch the issue using `gh issue view "$ISSUE_NUMBER" --repo "$REPO_FULL_NAME"` and format its data as Markdown before saving to `TICKET_FILE` (the resolved layer of `thoughts/shared/tickets/`). The Markdown format must include:

- Header: `# Issue #XXX: [title]`
- Metadata: URL, status (from labels), created date
- Sections: Problem to solve, Key details, Implementation notes (if applicable), References, Comments
- All comments formatted as subsections with author and date

Do NOT save raw JSON — always format as human-readable Markdown.

## Issue Quality Guidelines

- All issues must include a clear **problem to solve** — if user gives only implementation details, ask: "To write a good issue, please explain the problem you're trying to solve from a user perspective"
- Focus on "what" and "why"; include "how" only if well-defined
- Use labels for: size (`size:xs`, `size:small`, `size:medium`, `size:large`), area (`area:api`, `area:frontend`, `area:db`)
- Keep issues concise but complete

## Comment Quality Guidelines

Focus on extracting the **most valuable information** for a human reader:

- **Key insights over summaries**: What's the "aha" moment?
- **Decisions and tradeoffs**: What approach was chosen and what it enables/prevents
- **Blockers resolved**: What was preventing progress and how it was addressed
- **State changes**: What's different now and what it means for next steps
- **Surprises or discoveries**: Unexpected findings

Avoid:

- Mechanical lists of changes without context
- Restating what's obvious from code diffs
- Generic summaries that don't add value
- Passing markdown with backticks directly to `--body "..."`; prefer `--body-file` or `.claude/helpers/gh_issue_comment.sh`

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
