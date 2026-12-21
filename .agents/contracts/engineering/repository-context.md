# Repository and Project Context Contract

Workflow commands must resolve the target repository and artifact namespace from the current workspace or explicit configuration, not from GitHub CLI defaults.

## Connected development database

Use the database configured for the API in the current project directory for implementation, migrations, data cleanup, database-backed checks and the server used for manual verification. Check the effective host, port and database name before making changes. Keep credentials and full connection strings out of logs and reports.

When a workspace lacks a local app environment and the operator identifies an
existing configured checkout of the same project, use that configuration as
the source for the local process. Pass the environment file to the runtime and
override service origins to match the processes started for this workspace.
Keep the source checkout's files intact and avoid copying credentials into
the working tree.

Keep the configured `DATABASE_NAME` throughout the task. Use another database only when the user requests it. A recovery backup can protect the configured database before a migration or cleanup.

Roll back test fixtures in the same transaction when the code under test shares that transaction. For tests that write through HTTP or across connections, track the records the test creates, clean them up even after failure and verify their removal.

## Canonical Repository Context

Use `.claude/helpers/load_config.sh` or the dedicated helpers:

```bash
source .claude/helpers/load_config.sh
REPO_NAME="$TARGET_REPO_NAME"
REPO_FULL_NAME="$TARGET_REPO_FULL_NAME"
```

For one-off shell snippets:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
REPO_FULL_NAME=$(.claude/helpers/get_repo_full_name.sh)
```

The helper resolves repository context in this order:

1. `TARGET_REPO` from `.agents/.env` if intentionally provided.
2. `GITHUB_REPOSITORY` in CI-style environments.
3. `remote.origin.url` from the current git checkout.
4. Ambient `GH_REPO`.
5. `gh repo view` only as a last-resort fallback.

`TARGET_REPO` is an optional but explicit override in `owner/name` form. It identifies the GitHub repository whose issues, comments, Project items, and local `thoughts/shared/<repo>/...` artifacts belong to the current workflow.

This exists because template-based and fork-based projects often have an `upstream` remote or GitHub CLI default repository that differs from the workspace `origin`. Without a correct target repository, commands can:

- read a same-numbered issue from another repository;
- update a Project item belonging to the wrong repo or wrong Project;
- post comments to the wrong GitHub issue;
- write tickets, research, plans, handoffs, or process logs under the wrong `thoughts/shared/<repo>/` namespace.

If `remote.origin.url` reliably points at the intended GitHub repository, `TARGET_REPO` can remain empty. Set `TARGET_REPO` when the checkout has ambiguous remotes, a misleading GitHub CLI default, or no normal `origin`.

## Artifact Namespace

All `thoughts/shared/*/REPO_NAME/...` paths must use `TARGET_REPO_NAME` from the helper. Do not derive `REPO_NAME` with bare `gh repo view --json name -q '.name'`.

Never hard-code a project-specific artifact namespace such as `doctorgpt` or `singlepagestartup` in shared workflow instructions.

## GitHub Issue Operations

Use shared helpers when available:

- `.claude/helpers/gh_issue_comment.sh`
- `.claude/helpers/get_issue_status.sh`
- `.claude/helpers/update_issue_status.sh`
- `.claude/helpers/add_issue_to_project.sh`
- `.claude/helpers/create_issue_with_project.sh`

When a raw `gh issue ...` command is unavoidable, pass `--repo "$TARGET_REPO_FULL_NAME"` or run it after sourcing `.claude/helpers/load_config.sh`, which exports `GH_REPO="$TARGET_REPO_FULL_NAME"`.

If the current workspace lacks `.agents/.env` and an already configured
checkout of the same repository has been identified, verify both repository
contexts and the intended Project. Run the existing Project helper from the
configured checkout for authorized remote operations. Keep implementation
files and artifacts in the current workspace.

## GitHub Project Guardrails

Project helpers must select Project items by both:

- issue number; and
- target repository URL.

If a local ticket or process artifact for the issue records a GitHub Project owner/type/number that differs from `.agents/.env`, helpers must fail before reading or updating status. Update `.agents/.env` or the artifact metadata instead of continuing with the mismatched Project.
