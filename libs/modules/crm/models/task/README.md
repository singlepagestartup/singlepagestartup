# Task

CRM stores the current stage, assignment revision, status and next action. The RBAC Subject runs the task commands and reads its participants from RBAC and its orders and offers from Ecommerce.

The Task CRUD API uses `IModel`, the effective database row, including tasks
whose workflow links need repair. The Subject's scoped workflow operations
return `ITaskWorkflow` with the current funnel, store, customer, assignment,
orders and offers. The workflow service requires the primary funnel and
customer before running task commands.

See the [CRM workflow contract](../../README.md#store-workflows).
