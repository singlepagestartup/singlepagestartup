# Tasks to stages

Each task has one state row per active stage in its primary funnel. The
`variant` identifies the current stage, completed stages and stages that are
still pending. A `required` stage must run before the task can complete. New
tasks start with the stages in the published funnel. In a linear funnel,
inserting a first stage leaves existing tasks on their current stage. Closed
tasks retain their recorded states.

Rows with `variant = history` record task commands, their original IDs,
revisions, stage, status and comments. The operation key and digest identify
retries. The Subject applies an agent's decision in a linear funnel through
`Task.applyStageDecision`. CRM updates the state rows in one transaction.
The corresponding RBAC Execution holds the decision. Other commands that
write CRM history also use the operation key to identify retries.

The relation CRUD API reads and writes the persisted `taskId`, `stageId`,
`detail` and `externalCause` fields alongside the other history metadata.
The Subject's history operations use `findEvents` and `findByIdEvent` to obtain
resolved workflow history. These reads resolve the stage key from Stage and the funnel from the task's
primary funnel relation. A stage move without a command record leaves an
internal visit at that task revision. History reads the previous stage from
the latest earlier record, including those visits. Visits stay out of the
customer and manager timelines. A technical stage entry that continues billed
work carries the originating operation key. This lets the Subject settle the
same customer reservation after the next stage finishes.

A chat message is published in its Social thread. The RBAC Subject reads the
conversation and the current task stage when handling the input. The Execution
links to its actual input and output messages. Social records authorship and
read receipts per profile. Receiving a chat message creates no task history row.

A technical event such as a payment or a scheduled reminder can request work.
For a payment, the Subject looks up the payment notification by its published
operation key. The pending flag and queue timestamp belong to that technical
event. An acknowledgement finishes its work. The external system reference is
stored in `externalCause`.
