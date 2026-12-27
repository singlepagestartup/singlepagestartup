---
name: "core-10-research"
description: "Runs research phase and produces research artifact for an issue."
---

# core-10-research

Primary workflow skill. Canonical source: `.agents/workflows/engineering/core/10-research.md`.

## Required Behavior

1. Read `.agents/workflows/engineering/core/10-research.md` completely.
2. Enforce the same GitHub Project status gate and transitions.
3. Preserve all required comments/checkpoints described by the source command.
4. Write/update artifacts in the exact same repository paths.
5. Use `.claude/helpers/*.sh` for status operations.
6. For GitHub issue comments, use `.claude/helpers/gh_issue_comment.sh` with `--body-file` (or stdin) instead of inline `--body "..."` markdown.
7. Follow `.agents/contracts/engineering/repository-context.md` for repo/project context; never derive artifact namespaces from bare `gh repo view`.

For Subject actions, follow [One action, one route, one Permission](../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
as directed by the canonical workflow.

## Codex Adaptation Rules

- If the source references Claude `SlashCommand()`, continue in the same Codex context by executing the referenced command logic directly.
- Run parallel research subagents with `model="gpt-6.2-sol"` and
  `reasoning_effort="xhigh"` (Extra High). With `spawn_agent`, use
  `fork_turns="none"` and pass the project directory, issue, scope and
  evidence requirements in each assignment.
- Use the research roles in `.codex/agents/*.toml`. When a preset pins a
  different model or effort, launch a read-only assignment on the requested
  model with the default agent type. Have it read the matching adapter and
  canonical role before investigating.
- Keep failure handling and human-review gates equivalent to source behavior.
- Prefer bash-compatible execution for helper flows that use heredoc/body-file patterns.

## Inputs

- Accept the same inputs as `.agents/workflows/engineering/core/10-research.md` (issue number and optional flags/paths).

## Notes

Research output must remain compatible with downstream `core-20-plan`.
Update the issue process log with research-phase incidents and outcomes exactly as the source command describes.

## Final editorial pass

When this skill writes or returns prose intended for a person, load the project
`unslop` skill and apply `.agents/contracts/editorial-pass.md` after the
canonical workflow is complete. Preserve exact facts, evidence, identifiers,
paths, commands, required structure, and approval state.
