---
description: Review a branch from the current project directory
---

# Local review

Read `.agents/workflows/engineering/review_pr.md` for the review criteria.

1. Identify the requested branch or pull request and its base.
2. Fetch the relevant refs into the current repository if needed.
3. Review the changes with `git diff <base>...<head>`. Read a file at the reviewed revision with `git show <head>:<path>`. Both commands preserve the working directory and its index.
4. If the review requires executing the branch, use the same project directory. Preserve local changes before switching branches.

## Final editorial pass

Apply `.agents/contracts/editorial-pass.md` to the review findings and summary
once the evidence, code references and verification status are complete.
