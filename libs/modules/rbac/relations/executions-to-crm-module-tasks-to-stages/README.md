# Execution task stages

Each link points to one CRM task-stage record. The work service records the
stage where work began with the `origin-stage` variant. A system-triggered Execution also links its originating CRM record with `event`. For a customer message, the originating Social input is recorded in the Execution message relation. An execution
links a successful decision to the destination with `stage`. On this link,
`appliedRevision` identifies the visit to that stage. After a restart, the
assigned Subject can finish the reply for that visit. Retrying the work
reuses the execution for that input and operation. The originating task’s funnel identifies the Store.

A `queued-stage-entry` link associates the Decision with the destination
stage visit when its next action runs through the queue. The queued work reads
the selected action from that Decision, including when another employee takes
over the same visit.

If a configured action moves the task, RBAC links the destination stage
before queuing its next reply. CRM records the stage change within the task.

A `cart-proposal` link identifies the Execution whose delivered result
contains the selected offer, currency and quantity. Confirmation records the
quoted amount and version on the CRM history row.
