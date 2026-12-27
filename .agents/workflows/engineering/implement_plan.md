---
description: Implement technical plans from thoughts/shared/plans with verification
---

# Implement Plan

You are tasked with implementing an approved technical plan from `thoughts/shared/plans/`. These plans contain phases with specific changes and success criteria.

Use the [BDD testing convention](../../../README.md#testing-convention-bdd-required)
for acceptance criteria and tests. Apply the [review and verification steps](review_pr.md#before-a-commit-and-before-a-pull-request)
to the full change before reporting readiness, to each staged revision before
committing and to the final branch before publication.

## Getting Started

When given a plan path, resolve the [artifact namespace](../../contracts/engineering/repository-context.md#artifact-namespace) and verify that the plan belongs to the active layer.

- Read the plan completely and check for any existing checkmarks (- [x])
- Read the original ticket in the same layer and all files mentioned in the plan. Explicit references to the other layer provide historical context.
- **Read files fully** - never use limit/offset parameters, you need complete context
- Think deeply about how the pieces fit together
- Create a todo list to track your progress
- Start implementing if you understand what needs to be done

If no plan path provided, ask for one.

## Implementation Philosophy

Apply the [backend implementation contract](../../contracts/engineering/backend-code-style.md).
For Subject actions, implement the [separate routes and permissions](../../contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
and verify [independent grants and overrides](../../contracts/engineering/testing.md#subject-action-permissions).

When a plan changes MCP registrations or an API they call, use the [MCP development contract](../../contracts/engineering/mcp.md) to implement the operation in its owning layer and verify it through a client.

For frontend changes, read and apply
`.agents/contracts/engineering/frontend-components.md` before editing variants.

Plans are carefully designed, but reality can be messy. Your job is to:

- Follow the plan's intent while adapting to what you find
- Implement each phase fully before moving to the next
- Verify your work makes sense in the broader codebase context
- Update checkboxes in the plan as you complete sections

When things don't match the plan exactly, think about why and communicate clearly. The plan is your guide, but your judgment matters too.

If you encounter a mismatch:

- STOP and think deeply about why the plan can't be followed
- Present the issue clearly:

  ```
  Issue in Phase [N]:
  Expected: [what the plan says]
  Found: [actual situation]
  Why this matters: [explanation]

  How should I proceed?
  ```

## Verification Approach

Run database-backed checks against the [connected development database](../../contracts/engineering/repository-context.md#connected-development-database).

Follow `AGENTS.md`, "Validation timing and machine resources". Collect each
phase's success criteria during implementation. Run the checks only after the
requested changes are complete, before a commit or final results message. When
implementing several phases in one task, keep checks pending until that boundary.

- Run the relevant success criteria checks sequentially with resource monitoring
- Finish fixes before rerunning the affected checks
- Update your progress in both the plan and your todos
- Check off completed items in the plan file itself using Edit
- **Pause for human verification**: When handing completed work back to the user, after the required automated checks pass, inform the human that the work is ready for manual testing. Use this format:

  ```
  Phase [N] Complete - Ready for Manual Verification

  Automated verification passed:
  - [List automated checks that passed]

  Please perform the manual verification steps listed in the plan:
  - [List manual verification items from the plan]

  Let me know when manual testing is complete so I can proceed to Phase [N+1].
  ```

If instructed to execute multiple phases consecutively, skip the pause until the last phase. Otherwise, assume you are just doing one phase.

do not check off items in the manual testing steps until confirmed by the user.

## If You Get Stuck

When something isn't working as expected:

- First, make sure you've read and understood all the relevant code
- Consider if the codebase has evolved since the plan was written
- Present the mismatch clearly and ask for guidance

Use sub-tasks sparingly - mainly for targeted debugging or exploring unfamiliar territory.

## Resuming Work

If the plan has existing checkmarks:

- Trust that completed work is done
- Pick up from the first unchecked item
- Verify previous work only if something seems off

Remember: You're implementing a solution, not just checking boxes. Keep the end goal in mind and maintain forward momentum.

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
