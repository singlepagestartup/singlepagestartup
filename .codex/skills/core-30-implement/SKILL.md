---
name: "core-30-implement"
description: "Implement an approved plan or merge a reviewed PR into main and close its linked issues on request."
---

# core-30-implement

Primary workflow skill. Canonical source: `.agents/workflows/engineering/core/30-implement.md`.

## Required Behavior

1. Read `.agents/workflows/engineering/core/30-implement.md` completely.
2. For a request to merge a PR into `main`, follow [Post-Merge Cleanup](../../../.agents/workflows/engineering/core/30-implement.md#post-merge-cleanup) after repository preflight. For implementation, enforce the GitHub Project entry gate and transitions.
3. Preserve all required comments/checkpoints described by the source command.
4. Write/update artifacts in the exact same repository paths.
5. Use `.claude/helpers/*.sh` for status operations.
6. For GitHub issue comments, use `.claude/helpers/gh_issue_comment.sh` with `--body-file` (or stdin) instead of inline `--body "..."` markdown.
7. Follow `.agents/contracts/engineering/repository-context.md` for repo/project context; never derive artifact namespaces from bare `gh repo view`.
8. After commit and PR creation, run `.claude/helpers/submit_pr_for_code_review.sh ISSUE_NUMBER PR_NUMBER_OR_URL` before giving the final implementation answer. Do not treat `$commit` + `$describe-pr` as complete implementation finalization unless the issue status has been verified as `Code Review`.

For Subject actions, follow [One action, one route, one Permission](../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
as directed by the canonical workflow.

## Codex Adaptation Rules

- If the source references Claude `SlashCommand()`, continue in the same Codex context by executing the referenced command logic directly.
- For parallel research/planning tasks, use Codex subagents from `.codex/agents/*.toml`.
- Keep failure handling and human-review gates equivalent to source behavior.
- Prefer bash-compatible execution for helper flows that use heredoc/body-file patterns.

## Inputs

- Accept an issue number and optional flags or paths for implementation, or a request to merge a specific PR into `main`.

## Notes

Respect in-progress resume behavior and incident log handling exactly as source command describes.
Follow the canonical workflow for incident recording and post-merge cleanup.

## Final editorial pass

When this skill writes or returns prose intended for a person, load the project
`unslop` skill and apply `.agents/contracts/editorial-pass.md` after the
canonical workflow is complete. Preserve exact facts, evidence, identifiers,
paths, commands, required structure, and approval state.
