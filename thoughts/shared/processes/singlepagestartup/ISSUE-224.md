---
issue_number: 224
issue_title: "Prevent server API function objects from crossing shared Server/Client component boundaries"
repository: singlepagestartup
created_at: 2026-08-03T21:21:37Z
last_updated: 2026-12-18T01:02:12Z
status: closed
current_phase: complete
---

# Process Log: ISSUE-224 - Prevent server API function objects from crossing shared Server/Client component boundaries

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: not_started
- Current phase: complete
- Next step: Reopen #224 if the failure returns or a concrete Host route reproduces it. Capture the route, build, variant and first failing client boundary before revisiting scope.

## Phase Notes

### Create

- Summary: Created production bug issue #224 from a proven shared Server-to-Client serialization defect and moved it through Triage to Research Needed.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-224.md`, `thoughts/shared/processes/singlepagestartup/ISSUE-224.md`, https://github.com/singlepagestartup/singlepagestartup/issues/224.
- Notes: Type `bug`, priority `medium`, size `medium`; Project #2 status verified as Research Needed.

### Research

- Summary: Verified all eight dispatcher line ranges and the server factory fingerprint against commit `29370bcbf8`; documented the identical pattern in `subject-default` and the four admin-v1 dispatchers, the `"use client"` / `"use server"` placement in every branch file, the adapter prop order (`Component`, `Provider`, `clientApi`, `serverApi`, `{...props}`), the `isServer` contract (required boolean, no default, literal `false` in admin-v2 table/row/controller), the host render roots (`isServer={true}` everywhere except `layout.tsx:42`), the admin-v2 path (sidebar/cards in Server mode; overview tables switched to Client mode inside `"use client"` wrappers, 61/61), and the test setup (14 leaf-level Jest specs, no RSC boundary rendering anywhere). No static Server Component call site rendering a `serverApi`-carrying dispatcher with `isServer={false}` was found; the ticket's line references are all still accurate.
- Outputs: `thoughts/shared/research/singlepagestartup/ISSUE-224.md`.
- Notes: Issue has no comments; ticket unchanged. Research ran in a worktree without GitHub status or comment side effects; the orchestrating session owns the issue comment and status transition.

### Plan

- Summary: At `c589989d2e`, isolated production Flight renders reproduced the SDK transfer in 13 shared dispatchers and a separate Order render callback failure. The three approved phases cover a built Host regression, explicit inputs at the shared boundaries, and compatibility checks for both admins, generators and Startup overrides.
- Outputs: [Plan](../../plans/singlepagestartup/ISSUE-224.md), [updated research](../../research/singlepagestartup/ISSUE-224.md#planning-verification-2026-12-18) and [full plan on GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/224#issuecomment-7825839593).
- Notes: Resumed at the existing `Plan in Progress` gate after [PR #243](https://github.com/singlepagestartup/singlepagestartup/pull/243). The original production URL is unknown. All 104 selected frontend and Host tests and 294 generator tests passed. No implementation or built Host browser test ran during planning.

### Implement

- Implementation deferred on 2026-12-18. The August URL remains unknown. Isolated checks distinguished SDK serialization from ordinary server callback failures. Restricting props to shared base fields also broke two working views.
- [Decision and reproduction notes](../../research/singlepagestartup/ISSUE-224.md#decision-on-2026-12-18) and [archived plan](../../plans/singlepagestartup/ISSUE-224.md).
- No implementation, release or downstream migration. No framework change is queued.

## Incident Log

> Record only substantive incidents: debugging sessions, wrong assumptions, tool friction, helper failures, workflow gaps, or repeated recoveries.

<!-- incident-count: 6 -->

### Incident 1 — Project item was not immediately visible to the status helper

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: `create_issue_with_project.sh` created issue #224 and reported a successful Project add, but its immediate Triage update failed because the item lookup did not yet find issue #224 in Project #2.
- **Root Cause**: The newly added GitHub Project item was not visible to the lookup helper immediately after `gh project item-add`; visibility completed after a short propagation delay.
- **Fix**: Waited five seconds, then reran the canonical status helper for `Triage` and `Research Needed`; both updates succeeded and `get_issue_status.sh` verified `Research Needed`.
- **Preventive Action**: If item creation succeeds but the immediate lookup fails, do not recreate the issue or use a different Project path; retry the canonical status helper after a short bounded delay.
- **References**: `.claude/helpers/create_issue_with_project.sh`, `.claude/helpers/add_issue_to_project.sh`, `.claude/helpers/update_issue_status.sh`, `.claude/helpers/get_issue_status.sh`.

### Incident 2 — Editorial-pass contract referenced by CLAUDE.md does not exist

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: `CLAUDE.md` instructs agents to run the editorial pass defined in `.agents/contracts/editorial-pass.md` (Codex: `.codex/skills/unslop/SKILL.md`); neither file exists in the repository, and no file under `.agents`, `.codex`, or `.claude` matches `editorial` or `unslop`.
- **Root Cause**: Documentation references a contract that was never added (or was removed) from the checked-in tree.
- **Fix**: Applied a plain editorial pass (clear prose, preserved meaning, uncertainty, terminology, and formatting) to the research artifact and this log without a canonical checklist.
- **Preventive Action**: Treat the missing contract as a known gap; do not block a phase on it. Flag for `utilities/post_commit_retro.md` so the contract is either added or the CLAUDE.md / AGENTS.md references are corrected.
- **References**: `CLAUDE.md` ("Before storing, publishing, or returning prose ..."), `.agents/contracts/`, `.codex/`.

### Incident 3 — Worktree Bash guard refuses compound shell commands

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: Two batched Bash commands were refused with "this command is too complex to verify that it stays inside the worktree" even though every path was relative to the worktree.
- **Root Cause**: The worktree isolation guard rejects compound constructs such as `[ -f "$f" ] && { ...; }` and multi-file `for` loops mixing tests and braces; plain `for f in ...; do cat -n "$f"; done` loops, `cat ... 2>&1`, and single `git log` / `git show` invocations pass.
- **Fix**: Split the batches into simpler commands (one `git` command per call; `cat -n path 2>&1` instead of existence tests).
- **Preventive Action**: In worktree sessions, avoid `[ -f ] &&`, `{ }` groups, and `| cat` after `git` commands; issue one plain command per file group.
- **References**: This session's Bash calls for `libs/modules/blog/models/article/...` and `libs/shared/frontend/components/**/*.spec.*` listings.

### Incident 4 — The September baseline predates the current Host and readers

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The old catch-all route no longer exists. The old account of SDK props arriving at the record view and the test inventory no longer matches main.
- **Root Cause**: Routing, props mode and reader cleanup changed after `29370bcbf8`. The client branch still receives the full object before cleanup.
- **Fix**: Verified current imports and both render modes. Recorded the Flight results and current references above the historical study.
- **Preventive Action**: Test the first client element and the final view independently. Trace each caller to its client boundary.
- **References**: [December verification](../../research/singlepagestartup/ISSUE-224.md#planning-verification-2026-12-18), `libs/shared/frontend/components/src/lib/singlepage/default/index.tsx:39-60`.

### Incident 5 — Jest and standalone TypeScript report different baselines

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Direct Jest without VM modules could not load `path-to-regexp` in five suites. All 25 shared suites passed with the workspace flags. Standalone TypeScript still reported TS2322 and TS2352.
- **Root Cause**: The Nx target enables VM modules and the Jest preset disables diagnostics. One test error handler returns a stream. Another casts an incomplete mock to a query result.
- **Fix**: Used Node 24.22.3 and `node --experimental-vm-modules node_modules/jest/bin/jest.js --config libs/shared/frontend/components/jest.config.ts --runInBand`. Recorded both outstanding test diagnostics in the plan.
- **Preventive Action**: Use Nx or its exact Jest flags and compare type checks separately.
- **References**: `nx.json:69-83`, `jest.client-preset.js:11`, `default/loading.spec.tsx:47`, `find-by-id/index.spec.tsx:26` in the shared readers.

### Incident 6 — Comment preparation and GitHub preflight

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: A GitHub preflight timed out. A temporary-file cleanup command was blocked and the first inline comment builder stopped at a closing parenthesis.
- **Root Cause**: A transient TLS timeout affected the preflight. The shell rejected forced removal and parsed an embedded heredoc inside command substitution incorrectly.
- **Fix**: Retried preflight, checked existing comments, built the body in a shell function and piped it to the canonical helper. Verified the returned comment URL and complete body.
- **Preventive Action**: Use the helper's stdin mode and verify the last comment before retrying a post.
- **References**: `.claude/helpers/gh_issue_comment.sh`, `.claude/helpers/gh_retry.sh`.

## Reusable Learnings

- Next.js serialization errors that expose the full generated server API method set can be mapped safely to `libs/shared/frontend/server/api/src/lib/factory/index.ts` without retaining request data.
- A successful Project item add can precede lookup visibility by a few seconds; a bounded helper retry preserves workflow correctness without duplicate creation.
- Follow the imports to the first client component and check which props React must serialize there. A client parent can display server-rendered children. A client reader cannot invoke an ordinary render function created on the server.
- Keep a working variant with extra fields in the regression checks. An absent slug can hide an article without any serializer error.
