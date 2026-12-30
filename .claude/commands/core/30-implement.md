---
description: Implement an approved plan or merge a reviewed PR into main and close its linked issues on request.
model: sonnet
---

# Claude workflow adapter

Canonical source: `.agents/workflows/engineering/core/30-implement.md`.

For Subject actions, follow [One action, one route, one Permission](../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
as directed by the canonical workflow.

Read the canonical file completely and execute it in the current context. Keep
all status gates, helper calls, artifact paths, comments, checkpoints, and failure
handling exactly as defined there. Provider-specific slash-command invocation is
the only behavior supplied by this adapter.
