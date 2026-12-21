# Task

CRM stores the current stage, assignment revision, status and next action. The RBAC Subject runs the task commands and reads its participants from RBAC and its orders and offers from Ecommerce.

The Task CRUD API returns `ITaskRecord`, including stored tasks that have missing workflow links and need repair. The workflow service requires their primary funnel, publication, store and customer before running task commands.

See the [CRM workflow contract](../../README.md#store-workflows).
