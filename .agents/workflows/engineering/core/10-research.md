---
description: Research codebase for GitHub issue in "Research Needed" status
---

# Research Issue

You research the codebase to understand the issue context and document findings. Your only job is to document and explain the codebase as it exists today — do NOT suggest improvements or identify problems unless explicitly asked.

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

Follow `.agents/contracts/engineering/knowledge-first.md`: consult the process log, ticket, and existing research/plan artifacts (for this issue and related topics) before spawning any codebase-wide investigation. If a research document for this issue already exists, default to updating it with verification of its load-bearing claims instead of re-researching from scratch.

For MCP changes, trace an affected operation from its effective registration to the result the client receives. Use the [MCP development contract](../../../contracts/engineering/mcp.md) to identify its owner.

Classify each read and write under [Management by relationship, reading by audience](../../../contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience). Trace the guest cache, the audience of each record, and the active relationship required for each private action.

For protected user actions, trace [each action and its Permission](../../../contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
from the UI and SDK to the mounted method and path, installed role links,
middleware, handler and effective service. Record which actions share a route,
which resource links are checked and what Startup can override independently.
Distinguish a route decision from a later service denial.

## Status Gate

**Entry**: Issue must be in "Research Needed" or "Research in Progress" status (the latter allows resuming an interrupted session)

```bash
CURRENT_STATUS=$(.claude/helpers/get_issue_status.sh ISSUE_NUMBER)

if [[ "$CURRENT_STATUS" != "Research Needed" && "$CURRENT_STATUS" != "Research in Progress" ]]; then
  echo "❌ Cannot proceed: Issue #$ISSUE_NUMBER has status '$CURRENT_STATUS'"
  echo "This command requires status: 'Research Needed' or 'Research in Progress'"
  echo "Please move the issue to 'Research Needed' in the GitHub Project UI first, or use:"
  echo "  .claude/helpers/update_issue_status.sh ISSUE_NUMBER \"Research Needed\""
  exit 1
fi
```

## Process

1. **Resolve issue and read ticket file**:

   - Check for process file at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
   - If it exists, read it completely before starting research
   - If it does not exist, create it using `.agents/contracts/engineering/process-artifact.md`
   - Check if ticket file exists at `thoughts/shared/tickets/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
   - If no ticket file exists, fetch and format issue from GitHub:
     ```bash
     gh issue view ISSUE_NUMBER --repo "$REPO_FULL_NAME" --json title,body,comments,labels,url,createdAt
     ```
     Save as readable Markdown to `thoughts/shared/tickets/THOUGHTS_LAYER/ISSUE-{NUMBER}.md` with:
     - Header: `# Issue #XXX: [title]`
     - Metadata: URL, status, created date
     - Sections: Problem to solve, Key details, Implementation notes (if applicable), References, Comments
   - Read the ticket file completely
   - Read any linked documents or file references in the issue description/comments
   - If insufficient information to conduct research, add a comment asking for clarification:
     ```bash
     COMMENT_FILE="$(mktemp)"
     cat > "$COMMENT_FILE" <<'EOF'
     Need clarification before research: [specific question]
     EOF
     .claude/helpers/gh_issue_comment.sh ISSUE_NUMBER --body-file "$COMMENT_FILE"
     rm -f "$COMMENT_FILE"
     ```
     Then move back to "Research Needed" and EXIT

2. **Update status to "Research in Progress"**:

   ```bash
   .claude/helpers/update_issue_status.sh ISSUE_NUMBER "Research in Progress"
   ```

   - Update the process file:
     - `current_phase: research`
     - `Research: in_progress`
     - `Next step: complete research and move to Research in Review`

3. **Analyze and decompose the research question**:

   - Break down the issue into composable research areas
   - Think deeply about underlying patterns, connections, and architectural implications
   - Create a research plan using TodoWrite to track all subtasks
   - Identify specific components, patterns, or concepts to investigate
   - Determine which directories, files, or architectural patterns are relevant

4. **Read any directly mentioned files first**:

   - Read them FULLY (no limit/offset parameters) before spawning sub-tasks
   - This ensures full context before decomposing the research

5. **Spawn parallel sub-agent tasks for comprehensive research**:

   Create multiple Task agents to research different aspects concurrently:

   **For codebase research:**

   - **codebase-locator**: Find WHERE files and components live
   - **codebase-analyzer**: Understand HOW specific code works (without critiquing it)
   - **codebase-pattern-finder**: Find examples of existing patterns (without evaluating them)

   **For thoughts directory:**

   - **thoughts-locator**: Discover what documents exist about the topic
   - **thoughts-analyzer**: Extract key insights from specific relevant documents

   **For web research** (only if user explicitly asks or issue requires it):

   - **web-search-researcher**: External documentation and resources — always return links

   All agents are documentarians, not critics. They describe what exists without suggesting improvements.

6. **Wait for all sub-agents to complete and synthesize findings**:

   - IMPORTANT: Wait for ALL sub-agent tasks to complete before proceeding
   - Compile all sub-agent results (both codebase and thoughts findings)
   - Prioritize live codebase findings as primary source of truth
   - Use thoughts/ findings as supplementary historical context
   - Connect findings across different components
   - Include specific file paths and line numbers for reference
   - Highlight patterns, connections, and architectural decisions
   - Answer the research questions with concrete evidence
   - If the research phase encounters substantive friction (for example wrong assumptions, misleading historical context, helper/tooling friction, or repeated file-discovery dead ends), record it in the process file incident log using `.agents/contracts/engineering/process-artifact.md`

7. **Gather metadata and document findings**:

   - Get current git metadata:
     ```bash
     git log -1 --format="%H"   # commit hash
     git branch --show-current  # branch name
     ```
   - Save to `thoughts/shared/research/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
   - Use existing research structure with YAML frontmatter:

   ```markdown
   ---
   date: [Current date and time with timezone in ISO format]
   researcher: [username from gh api user -q '.login']
   git_commit: [Current commit hash]
   branch: [Current branch name]
   repository: [REPO_NAME]
   topic: "[Issue title / research topic]"
   tags: [research, codebase, relevant-component-names]
   status: complete
   last_updated: [YYYY-MM-DD]
   last_updated_by: [username]
   ---

   # Research: [Issue Title / Research Topic]

   **Date**: [date]
   **Researcher**: [username]
   **Git Commit**: [hash]
   **Branch**: [branch]
   **Repository**: [REPO_NAME]

   ## Research Question

   [What was researched and why]

   ## Summary

   [High-level findings — describe what exists, answering the research questions]

   ## Detailed Findings

   ### [Component/Area 1]

   - Description of what exists (`file.ext:line`)
   - How it connects to other components
   - Current implementation details (without evaluation)

   ### [Component/Area 2]

   ...

   ## Code References

   - `path/to/file.ts:123` - Description of what's there
   - `another/file.ts:45-67` - Description of the code block

   ## Architecture Documentation

   [Current patterns, conventions, and design implementations found in the codebase]

   ## Historical Context (from thoughts/)

   [Relevant insights from thoughts/ directory with references]

   ## Related Research

   [Links to other research documents, with their actual paths]

   ## Open Questions

   [Any areas that need further investigation]
   ```

8. **Add GitHub issue comment with research summary and the resolved research path**:

   ```bash
   COMMENT_FILE="$(mktemp)"
   cat > "$COMMENT_FILE" <<'EOF'
   Research complete: `thoughts/shared/research/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`

   Key findings:
   - [Major finding 1]
   - [Major finding 2]
   - [Major finding 3]
   EOF
   .claude/helpers/gh_issue_comment.sh ISSUE_NUMBER --body-file "$COMMENT_FILE"
   rm -f "$COMMENT_FILE"
   ```

9. **Update status to "Research in Review"**:

   ```bash
   .claude/helpers/update_issue_status.sh ISSUE_NUMBER "Research in Review"
   ```

   - Update the process file:
     - `Research: completed`
     - phase summary/outputs referencing the research artifact path
     - `Next step: human review, then core/20-plan`

## Exit

- [ ] Research documented at `thoughts/shared/research/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
- [ ] Process file updated at `thoughts/shared/processes/THOUGHTS_LAYER/ISSUE-{NUMBER}.md`
- [ ] Issue commented with research summary and document link
- [ ] Status updated to "Research in Review" in GitHub Project

## Completion Message

```
✅ Completed research for #ISSUE_NUMBER: [issue title]

Research topic: [research topic description]

Created at: thoughts/shared/research/THOUGHTS_LAYER/ISSUE-NUM.md
Attached to the GitHub issue as a comment
Issue moved to "Research in Review" status

Key findings:
- [Major finding 1]
- [Major finding 2]
- [Major finding 3]

View the issue: [ISSUE_URL]
```

## Important Notes

- Always use parallel Task agents to maximize efficiency and minimize context usage
- Reuse existing research with verification (`.agents/contracts/engineering/knowledge-first.md`): when a research document already covers the topic, spot-check the claims this issue depends on against live code instead of relaunching a full research sweep; never trust recorded notes over live code when they conflict
- The thoughts/ directory provides historical context to supplement live findings
- Focus on finding concrete file paths and line numbers for developer reference
- Research documents should be self-contained with all necessary context
- Process file updates should capture workflow friction and reusable fixes, not duplicate the full research narrative
- **CRITICAL**: You and all sub-agents are documentarians, not evaluators — document what IS, not what SHOULD BE
- **NO RECOMMENDATIONS**: Only describe the current state of the codebase
- **File reading**: Always read mentioned files FULLY (no limit/offset) before spawning sub-tasks
- **Path quoting**: In zsh, always wrap paths containing glob characters (`[`, `]`, `*`, `?`) in single quotes (for example `'apps/host/app/[[...url]]/page.tsx'`) to avoid shell expansion errors
- **GitHub Comment Body Safety**: never use markdown comment text with backticks directly in `--body "..."`; use `.claude/helpers/gh_issue_comment.sh` with `--body-file` (or stdin)
- Be unbiased — document all related files and how systems work today, don't jump to implementation ideas

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
