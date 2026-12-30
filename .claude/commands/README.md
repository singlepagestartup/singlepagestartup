# Claude Code Commands

This directory contains Claude-native discovery adapters for SinglePageStartup
workflows.

Canonical process definitions live in `.agents/workflows/**`. Every command file
here preserves its public slash-command path while routing to exactly one
canonical source.

## Workflow Contracts

Every phase command relies on shared contracts in
`.agents/contracts/engineering/`; `.claude/references/` contains compatibility
adapters for older path references.

| Contract                         | Purpose                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------- |
| `repository-context-contract.md` | Resolving the target repo/Project and artifact namespace (upstream vs child) |
| `process-artifact-contract.md`   | Persistent cross-phase process log: incidents, fixes, reusable learnings     |
| `knowledge-first-contract.md`    | Lookup order and reuse-with-verification rules                               |

Pre-development is exposed as `/singlepagestartup` and routes to
`.agents/workflows/pre-development.md`.

## Core Linear Cycle Commands

The main development workflow uses these unified commands with explicit phase gates:

| Command                | Purpose                            | Status Entry    | GitHub Status                        |
| ---------------------- | ---------------------------------- | --------------- | ------------------------------------ |
| `core/next.md`         | Auto-dispatch to the correct phase | Any             | Reads status, routes automatically   |
| `core/00-create.md`    | Create new issue                   | None            | Triage → Research Needed             |
| `core/10-research.md`  | Research codebase                  | Research Needed | Research Needed → Research in Review |
| `core/20-plan.md`      | Create implementation plan         | Ready for Plan  | Ready for Plan → Plan in Review      |
| `core/30-implement.md` | Implement approved plan            | Ready for Dev   | Ready for Dev → Code Review          |

**Linear Pipeline**:

```
create → research → plan → implement → code review → merge → done
```

Each command has an explicit **status gate** — you can only proceed when the issue is in the correct GitHub Project status.

After phases that require human review (Research in Review, Plan in Review): manually advance the issue status in GitHub Project, then run `/core/next` again.

When the user asks to merge a PR into `main`, [finish the linked work](../../.agents/workflows/engineering/core/30-implement.md#post-merge-cleanup)
in the same task, including the Project transition to `Done`.

## Utility Commands

Supporting commands used by the main workflow:

| Command                          | Purpose                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `utilities/commit.md`            | Create git commits (used by implement phase)                                         |
| `adapt-upstream.md`              | Explicitly adapt already integrated upstream changes using local commit instructions |
| `utilities/describe_pr.md`       | Generate PR descriptions (used by implement phase)                                   |
| `utilities/post_commit_retro.md` | Analyze workflow friction after a commit/session and propose reusable improvements   |

## Special Purpose Commands

These commands serve specific needs outside the main linear cycle:

| Command                   | Purpose                                           |
| ------------------------- | ------------------------------------------------- |
| `debug.md`                | Investigate logs, database state, and git history |
| `founder_mode.md`         | Post-hoc workflow for experimental features       |
| `linear.md`               | Linear ticket management                          |
| `local_review.md`         | Review a branch in the current project directory  |
| `review_pr.md`            | Review a PR or local diff using shared SPS rules  |
| `validate_plan.md`        | Validate implementation against plan              |
| `create_handoff.md`       | Create handoff document                           |
| `resume_handoff.md`       | Resume work from handoff                          |
| `setup_github_project.md` | Create GitHub Project with workflow               |
| `github.md`               | GitHub Project issue management                   |
| `github_status.md`        | Check GitHub issue status                         |

## Legacy Ralph Loop Commands

These commands are the original Ralph Loop workflow. They remain functional but the new `core/` commands provide a more unified approach with explicit phase gates:

| Command             | Purpose                       |
| ------------------- | ----------------------------- |
| `ralph_research.md` | Research phase (legacy)       |
| `ralph_plan.md`     | Planning phase (legacy)       |
| `ralph_impl.md`     | Implementation phase (legacy) |

## Workflow Statuses

The GitHub Project uses these statuses to gate progress:

| Status                                                      | Purpose                              |
| ----------------------------------------------------------- | ------------------------------------ |
| Triage                                                      | Initial review and categorization    |
| Spec Needed                                                 | More detail required before research |
| Research Needed → Research in Progress → Research in Review | Investigation phase                  |
| Ready for Plan → Plan in Progress → Plan in Review          | Planning phase                       |
| Ready for Dev → In Dev → Code Review                        | Implementation phase                 |
| Done                                                        | Completed                            |

## Using the Commands

Each command is invoked via `/command_name` in Claude Code:

```
/core/next 142        # recommended — auto-detects phase and runs the right command
/core/00-create       # create a new issue from scratch
/core/10-research 142 # run directly if needed
/core/20-plan 142
/core/30-implement 142
```

For issue-specific commands, specify the issue number as argument.

If no issue number is provided, the command will prompt you to select one from the appropriate GitHub Project status.
