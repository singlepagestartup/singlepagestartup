---
name: review-pr
description: Review SPS PRs or local diffs for module/service boundaries, frontend and Studio contracts, instance composition, and API/cache behavior.
---

# review-pr

Canonical source: `.agents/workflows/engineering/review_pr.md`.

Read that workflow completely and apply it to the requested revision. It owns
the review scope, architecture rules, documentation routing, findings format,
and action boundaries.

Apply [Public imports and environment names](../../../.agents/workflows/engineering/review_pr.md#public-imports-and-environment-names)
when checking named library exports and new settings with an `SPS_` prefix.

For every reader and user action, apply [Management by relationship, reading by audience](../../../.agents/workflows/engineering/review_pr.md#management-by-relationship-reading-by-audience).

For authorization changes, apply [Subject action routes](../../../.agents/workflows/engineering/review_pr.md#subject-action-routes) and [API and cache review](../../../.agents/workflows/engineering/review_pr.md#api-and-cache-review).

## Final editorial pass

Use the project `unslop` skill and
`.agents/contracts/editorial-pass.md` for human-facing review prose; the
canonical workflow supplies the editorial requirements.
