---
issue_number: 240
issue_title: "Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks"
repository: singlepagestartup
created_at: 2026-09-18T00:20:00Z
last_updated: 2026-12-19T22:31:42Z
status: active
current_phase: plan
---

# Process Log: ISSUE-240 - Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: not_started
- Current phase: plan
- Next step: Human review of the revised plan, then core/30-implement after approval.

## Phase Notes

### Create

- Summary: Created issue #240 from a quality audit that ran every scoped test lane from a clean worktree of `main` (`29370bcbf8`), added it to Project #2, and moved it through Triage to Research Needed.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-240.md`, `thoughts/shared/processes/singlepagestartup/ISSUE-240.md`, https://github.com/singlepagestartup/singlepagestartup/issues/240.
- Notes: Evidence was collected by running `nx run-many --target=jest:test` per project group, `@sps/backend-utils:test`, direct `jest -c` runs for orphaned configs, and `tools/testing/test-scenario-issue.sh` for issues 160, 152 and 154 with an isolated API on port 4010. Companion issue: #241.

### Research

- Summary: At `1a3b0c5a60`, API unit discovery excludes scenarios and the MCP upload test uses the configured URL. The scoped list omits 144 of 843 Jest files. Direct runs of the omitted files passed 1,626 tests with one explicit skip. The single-file command still fails. The scenario script selects an API before checking credentials and lacks a deadline for Jest and shutdown.
- Outputs: [Research](../../research/singlepagestartup/ISSUE-240.md) and [GitHub summary](https://github.com/singlepagestartup/singlepagestartup/issues/240#issuecomment-7874322240). GitHub Project status verified as Research in Review.
- Notes: #241 restored 422 and renamed the target. An isolated shell probe with substitute processes confirmed the exit code and port ownership. The historical live API hang and the complete clean-environment run remain unverified.

### Plan

- Summary: The first plan would have enabled every missed suite at once. The reviewer asked for a behavioral audit of all tests before expanding the scoped command. The revision starts with the shopper's cart and order access. Startup can supply its own actions and data while the shared scenario checks the outcome. The remaining phases cover isolation, reliable shutdown, Nx selection and the single-file command.
- Outputs: [Revised plan](../../plans/singlepagestartup/ISSUE-240.md), [behavior audit](../../research/singlepagestartup/ISSUE-240-test-audit.md), [decisions by test location](../../research/singlepagestartup/ISSUE-240-test-audit.tsv) and the [superseded first summary](https://github.com/singlepagestartup/singlepagestartup/issues/240#issuecomment-7874685937).
- Notes: The reviewer accepted the research and requested changes to the first plan. The project moved back to Plan in Progress during revision. All 1,061 files were reviewed. Completed reports for 945 files contain 7,653 passes, 12 failures and two skips. Two type contracts and the two-stage PDF check were verified separately. One hundred files were collected without execution and 12 received source review only. The audit records missing local evidence and project-specific assumptions. No implementation was approved.
- Verification: Reviewed the five issue documents against the ticket and the current test inventory. Checked metadata, local links, line references, one decision per test location and agreement with test reports. Excluded other issues' workspace documents and local diagnostics from this commit. No application or test code changed.

### Implement

- Summary:
- Outputs:
- Notes:

## Incident Log

> Record only substantive incidents: debugging sessions, wrong assumptions, tool friction, helper failures, workflow gaps, or repeated recoveries.

<!-- incident-count: 9 -->

### Incident 1 — Project item was not immediately visible to the status helper

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: `create_issue_with_project.sh` created the issue and added it to Project #2, but its immediate Triage update failed with `Issue #240 ... not found in GitHub Project #2`.
- **Root Cause**: GitHub Project item visibility lagged behind the successful add operation (same behavior recorded for #224 and #226).
- **Fix**: Waited five seconds and reran `update_issue_status.sh` for Triage and Research Needed; `get_issue_status.sh` then returned Research Needed.
- **Preventive Action**: Keep the bounded retry; do not recreate the issue.
- **References**: `.claude/helpers/create_issue_with_project.sh`, `.claude/helpers/update_issue_status.sh`.

### Incident 2 — Unit lane failures were caused by a foreign API on port 4000

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: `api:jest:test` reported `Expected: 4, Received: 8` and `Permission error` responses instead of connection errors.
- **Root Cause**: The scenario specs picked up by the unit lane talked to an unrelated project's API that happened to listen on `localhost:4000` on the audit machine.
- **Fix**: Identified the process owner with `lsof` and re-ran the scenarios through the runner with `SCENARIO_REUSE_API=0 SCENARIO_API_PORT=4010`.
- **Preventive Action**: Before trusting a scenario or unit result that depends on `API_SERVICE_URL`, confirm which checkout owns the listening process.
- **References**: `tools/testing/test-scenario-issue.sh`, `apps/api/jest.config.ts`.

### Incident 3 — The historical single-file workaround selects the entire project

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The root command fails on `@sps/source`. The project-qualified `--testFile=apps/mcp/actions.spec.ts` returns 0 but selects all 15 MCP files.
- **Root Cause**: Nx resolves the implicit project from the current directory. Since `682f1c222a`, the target forwards arguments directly to Jest through `nx:run-commands`.
- **Fix**: Verified that `npx nx run mcp:jest:test --runTestsByPath apps/mcp/actions.spec.ts --listTests --output-style=static` selects only the requested file. The npm command remains unchanged.
- **Preventive Action**: Check the selected paths before relying on a successful exit code.
- **References**: `package.json:30`, `nx.json:69-84`, `.vscode/tasks.json:5-12`, handoffs for #175 and #185.

### Incident 4 — Memory pressure interrupted the parallel run

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The parallel scoped run slowed under memory pressure and was interrupted with code 130 after 142 suites passed.
- **Root Cause**: The command allowed three simultaneous Jest projects with two workers each on an already busy machine. The contribution of each process was not measured.
- **Fix**: Counted the files from the live Nx graph and Jest discovery. Ran the omitted suites one project at a time with `--runInBand`. Repeated API unit tests separately with the MCP env file hidden.
- **Preventive Action**: Keep discovery results, partial runs and completed test counts separate. Use the existing project directory and avoid overlapping resource-intensive runs.
- **References**: `package.json:33`, `nx.json:79`, [verification results](../../research/singlepagestartup/ISSUE-240.md#проверки-и-ограничения).

### Incident 5 — Nx printed a warning before the task graph

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Parsing the output of `nx run-many --target=jest:test --graph=stdout` as JSON failed.
- **Root Cause**: Nx printed a warning about the Knowledge project input on the same stream before the JSON.
- **Fix**: Used the public Nx project graph API and verified task counts with `--graph=<file.json>`. Without a project list, Nx selected 34 unit tasks and 16 integration tasks. Removed the temporary files.
- **Preventive Action**: Read project metadata through `@nx/devkit`. Use a separate graph file for command-line comparisons.
- **References**: `libs/modules/knowledge/project.json:13`, `tools/agents/module-dependencies.mjs:563-567`.

### Incident 6 — Test discovery was mistaken for a behavior audit

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The proposed change treated a passing test in an omitted project as evidence that the test should be enabled unchanged.
- **Root Cause**: The first plan measured project coverage without verifying what the tests could detect in a different Startup implementation.
- **Fix**: Compared each case with current code and product discussions. Included the new MCP test, the two additional Social files and all non-Jest test files.
- **Preventive Action**: Start with the outcome, retain unique failure cases and verify replacements against deliberately wrong results.
- **References**: [Behavior audit](../../research/singlepagestartup/ISSUE-240-test-audit.md).

### Incident 7 — Project status helper failed during a rate limit

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The helper reported an unknown owner type when moving the issue back to Plan in Progress.
- **Root Cause**: The GraphQL budget was exhausted during the owner lookup.
- **Fix**: Checked the reset time, retried after the reset and confirmed the project status.
- **Preventive Action**: Inspect the API response before changing repository configuration.
- **References**: `.claude/helpers/update_issue_status.sh`, `.claude/helpers/get_issue_status.sh`.

### Incident 8 — One RBAC process ran out of heap

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: A single in-band run stopped after 251 seconds with code 134. Stripe and cart persistence had already failed.
- **Root Cause**: V8 reached its heap limit. The source of retained memory was not established.
- **Fix**: Accounted for all 359 files in 11 independent runs. The cart test passed alone. Stripe still rejected an additional client option while the expected idempotency key matched.
- **Preventive Action**: Check full selection, memory and repeatability before switching the shared command. Test the billing outcome and control the timing of cart saves.
- **References**: [Audit measurements](../../research/singlepagestartup/ISSUE-240-test-audit.md#время-память-и-завершение).

### Incident 9 — Scenario collection kept Redis reconnection timers alive

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Jest wrote the collection report but did not exit with networking disabled.
- **Root Cause**: In collection mode, #280 and #502 each left an ioredis reconnect timer active. Collection does not run cleanup hooks. The original issue with a live API remains unconfirmed.
- **Fix**: Isolated each file, verified that the other 28 exited together and stopped only the diagnostic processes.
- **Preventive Action**: Delay connection setup until execution. Check discovery, setup failure and normal shutdown separately.
- **References**: `issue-280/registration.scenario.spec.ts:22-24`, `issue-502/backend-publications.scenario.spec.ts:41-43`.

## Reusable Learnings

- The Jest plugin in `nx.json:94-104` covers Knowledge only. Compare `nx show projects --withTarget=jest:test --json` with the npm project list and Jest discovery for each config.
- `nx run-many --projects=<list>` silently skips projects that lack the target; count the projects in the "Running target ... for N projects" line.
