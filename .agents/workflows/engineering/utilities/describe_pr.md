---
description: Generate comprehensive PR descriptions following repository templates
---

# Generate PR Description

You are tasked with generating a comprehensive pull request description following the repository's standard template.

## Repository / artifact preflight

Follow the [artifact namespace contract](../../../contracts/engineering/repository-context.md#artifact-namespace) in both standalone and core invocations. Resolve and keep the GitHub target in the same shell context before reading the template or looking up a PR:

```bash
source .claude/helpers/load_config.sh || exit 1
REPO_FULL_NAME="$TARGET_REPO_FULL_NAME"
THOUGHTS_LAYER="$(bun --no-env-file tools/agents/thoughts/index.ts layer --repo "$TARGET_REPO_FULL_NAME")" || exit 1
```

## Steps to follow:

1. **Read the PR description template:**

   - First, check if `thoughts/shared/pr_description.md` exists
   - This repository should carry a portable default template at that path; downstream projects may edit it locally
   - If it doesn't exist, inform the user that their `humanlayer thoughts` setup is incomplete and they need to create a PR description template at `thoughts/shared/pr_description.md`
   - Read the template carefully to understand all sections and requirements

Apply the [PR review and verification steps](../review_pr.md#before-a-commit-and-before-a-pull-request)
before publishing a branch, creating a PR or updating its description. Check
the actual base and head. Keep previous verification separate from fresh runs.

2. **Identify the PR to describe:**

   - If a PR URL was supplied, verify its repository against `REPO_FULL_NAME` and extract its numeric PR number before making a request.
   - In standalone use with no PR identifier, obtain `BRANCH` from `git branch --show-current` and look for its PR with `gh pr view "$BRANCH" --repo "$REPO_FULL_NAME" --json url,number` when on a feature branch. If there is no associated PR, or the checkout is on main/master, list open PRs with `gh pr list --repo "$REPO_FULL_NAME" --limit 10 --json number,title,headRefName,author` and ask the user which PR to describe. Resolve request failures before treating a PR as absent.
   - When invoked by `core/30-implement.md`, use the intended `BRANCH` and `BASE_BRANCH`. Query open PRs with `gh pr list --repo "$REPO_FULL_NAME" --head "$BRANCH" --base "$BASE_BRANCH" --json url,number,headRefName,baseRefName,isCrossRepository`. Select only the PR from the target repository with the intended branch and base. A successful response with no matching PR establishes its absence. If branch publication and PR creation are authorized, create a draft using `gh pr create --repo "$REPO_FULL_NAME" --base "$BASE_BRANCH" --head "$BRANCH" --draft --title "$PR_TITLE" --body ""`. Verify the returned URL and extract the number. If selection is ambiguous or the request fails, resolve that before continuing.
   - Fetch the selected PR again with `gh pr view "$PR_NUMBER" --repo "$REPO_FULL_NAME" --json url,number,title,state,headRefName,headRefOid,baseRefName,isCrossRepository`. Verify that the returned `number` matches the selected number and `url` refers to `https://github.com/<REPO_FULL_NAME>/pull/<number>`. In core, also verify `isCrossRepository` is false, the head and base names match the intended branches, and the head commit matches the implementation revision. Stop on any mismatch.

   Resolve the description path once:

   ```bash
   DESCRIPTION_FILE="$(bun --no-env-file tools/agents/thoughts/index.ts path prs "${PR_NUMBER}_description.md" --repo "$TARGET_REPO_FULL_NAME")" || exit 1
   ```

3. **Check for existing description:**

   - Check whether `DESCRIPTION_FILE` already exists in the active layer.
   - If it exists, read it and inform the user you'll be updating it
   - Consider what has changed since the last description was written
   - If it is absent, use the shared template from step 1.

4. **Gather comprehensive PR information:**

   - Get the full PR diff with `gh pr diff "$PR_NUMBER" --repo "$REPO_FULL_NAME"`.
   - Get commit history and metadata with `gh pr view "$PR_NUMBER" --repo "$REPO_FULL_NAME" --json commits,baseRefName,headRefName,url,title,number,state,isCrossRepository`.
   - Use the repository and number verified in step 2 for the review. Stop on errors that prevent confirming the PR's identity.

5. **Analyze the changes thoroughly:** (ultrathink about the code changes, their architectural implications, and potential impacts)

   - Read through the entire diff carefully
   - For context, read any files that are referenced but not shown in the diff
   - Understand the purpose and impact of each change
   - Identify user-facing changes vs internal implementation details
   - Look for breaking changes or migration requirements
   - Read `.agents/contracts/engineering/downstream-migrations.md` and collect
     every commit's downstream trailers. For legacy commits inspect the diff
     for child adaptation needs; missing trailers do not mean no impact.

6. **Handle verification requirements:**

   - Look for any checklist items in the "How to verify it" section of the template
   - For each verification step:
     - If it's a command you can run (like `make check test`, `npm test`, etc.), run it
     - If it passes, mark the checkbox as checked: `- [x]`
     - If it fails, keep it unchecked and note what failed: `- [ ]` with explanation
     - If it requires manual testing (UI interactions, external services), leave unchecked and note for user
   - Document any verification steps you couldn't complete

7. **Generate the description:**

   - Fill out each section from the template thoroughly:
     - Answer each question/section based on your analysis
     - Be specific about problems solved and changes made
     - Focus on user impact where relevant
     - Include technical details in appropriate sections
     - Write a concise changelog entry
   - Ensure all checklist items are addressed (checked or explained)
   - Include a concise **Downstream migration** section with the reason,
     affected child conditions, concrete actions, and verification, reconciled
     against the final diff. Keep an equivalent final trailer paragraph ready
     for an authorized squash/reword so the instructions survive in Git, not
     solely in the PR body. Never merge as part of description generation.

8. **Save and sync the description:**

   - Write the completed description to `DESCRIPTION_FILE`, creating its parent directory if necessary.
   - Show the user the generated description

9. **Update the PR:**

   - Update the PR with `gh pr edit "$PR_NUMBER" --repo "$REPO_FULL_NAME" --body-file "$DESCRIPTION_FILE"`.
   - Confirm the update was successful
   - If any verification steps remain unchecked, remind the user to complete them before merging

10. **Return to implementation finalization when applicable:**

- When the selected PR is from the current `issue-N` branch and `isCrossRepository` is false, resolve the implementation progress file with `bun --no-env-file tools/agents/thoughts/index.ts path handoffs "ISSUE-${ISSUE_NUMBER}-progress.md" --repo "$TARGET_REPO_FULL_NAME"`, where `ISSUE_NUMBER` is `N`.
- If that file exists, return to `core/30-implement.md` step 8c with the verified PR number and URL. Submit only once, when the PR is open and ready for review. A draft remains in development until its author authorizes review.

## Important notes:

- This command works across different repositories - always read the local template
- Be thorough but concise - descriptions should be scannable
- Focus on the "why" as much as the "what"
- Include any breaking changes or migration notes prominently
- If the PR touches multiple components, organize the description accordingly
- Always attempt to run verification commands when possible
- Clearly communicate which verification steps need manual testing

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
