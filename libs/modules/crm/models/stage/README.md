# Stage

A stage defines one step in a CRM workflow, including its actions, waiting
policy, assignee and work instructions. Workflow commands use its key.
Relations and historical records use its UUID. The funnel-to-stage relation
sets its position. Removing a stage from a funnel preserves its task history.

The employee's profile holds the skills available for task work. The workflow
schema still reads `skillIds` from historical definitions for compatibility.
Execution uses the [automatic task skill selection contract](../../../rbac/models/execution/README.md#automatic-task-skill-selection).
