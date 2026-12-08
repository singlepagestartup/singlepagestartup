# Execution task stages

Each link points to one CRM task-stage record. The work service records the
stable stage where work began with the `origin-stage` variant and its
triggering history record with `event` in the same transaction. An execution
links a successful decision to the destination with `stage`. On this link,
`appliedRevision` identifies the visit to that stage. After a restart, the
assigned Subject can finish the reply for that visit. Retrying the work
reuses its origin and event. The originating task’s funnel identifies the Store.

CRM reads the trigger for an execution-backed transition through the
Execution's `event` link. The transition links to the Execution as
`model-result` when the Execution itself supplies the result and as
`transition` when a file supplies the evidence.

A `cart-proposal` link identifies the Execution whose delivered result
contains the selected offer, currency and quantity. Confirmation records the
quoted amount and version on the CRM history row.
