# Repository and Project Context Contract

Workflow commands must resolve the target repository and artifact namespace from the current workspace or explicit configuration, not from GitHub CLI defaults.

## Connected development database

Use the database configured for the API in the current project directory for implementation, migrations, data cleanup, database-backed checks and the server used for manual verification. Check the effective host, port and database name before making changes. Keep credentials and full connection strings out of logs and reports.

For local writes, set `API_SERVICE_URL` and `NEXT_PUBLIC_API_SERVICE_URL`
before importing the SDK. Compare the model's
`serverHost` or `clientHost` with the intended API origin. The CRUD factory
captures the host when it builds the methods. Passing `host` to a call leaves
that destination unchanged. If the origins differ, stop and restart the
process with the corrected environment before writing any fixtures.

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

`TARGET_REPO` is an optional override in `owner/name` form for GitHub issues, comments, PRs and Project items. Keep the actual repository name in document metadata and GitHub requests. For operations that also use a local document, [check its owner](#artifact-namespace) first.

This exists because template-based and fork-based projects often have an `upstream` remote or GitHub CLI default repository that differs from the workspace `origin`. Without a correct target repository, commands can:

- read a same-numbered issue from another repository;
- update a Project item belonging to the wrong repo or wrong Project;
- post comments to the wrong GitHub issue;
- publish the contents of another project's local document.

If `remote.origin.url` reliably points at the intended GitHub repository, `TARGET_REPO` can remain empty. Set `TARGET_REPO` when the checkout has ambiguous remotes, a misleading GitHub CLI default, or no normal `origin`.

## Artifact Namespace

Use `thoughts/shared/<category>/<layer>/<relative-path>` for `tickets`,
`research`, `plans`, `processes`, `handoffs`, `retrospectives` and `prs`.
Keep nested files and evidence in the same layer as their document. The shared
template stays at `thoughts/shared/pr_description.md`.

Use the [Studio repository rule](../inheritance.md#layer-resolution) in automatic
mode. The framework writes `singlepage`. Each downstream repository writes
`startup`. Issue and PR numbers identify independent records in each repository.
When the active record is missing, start with the applicable template or fetch
the record from the selected repository. Never fall back to another layer,
an old folder, or a merged `default` view. Read a different layer only as
explicitly identified historical context.

Run the path command from the project root. Local use requires no GitHub login.

```bash
bun --no-env-file tools/agents/thoughts/index.ts path prs 259_description.md
```

For an operation that also uses GitHub, load the configuration in the same
shell and check the full target, including the owner, before using any document.
Stop on a nonzero exit. Never substitute a short repository name for the layer.

```bash
source .claude/helpers/load_config.sh || exit 1
THOUGHTS_LAYER=$(bun --no-env-file tools/agents/thoughts/index.ts layer --repo "$TARGET_REPO_FULL_NAME") || exit 1
PLAN_FILE=$(bun --no-env-file tools/agents/thoughts/index.ts path plans "ISSUE-$ISSUE_NUMBER.md" --repo "$TARGET_REPO_FULL_NAME") || exit 1
```

Use the selected path throughout the operation, including cleanup and
`--body-file`. If a recognized `origin` disagrees with the target, inspect
the remote and configured repository before continuing. For older archives,
follow [the upgrade instructions](downstream-migrations.md#engineering-documents-in-thoughtsshared).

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
