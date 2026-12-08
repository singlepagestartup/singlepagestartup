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

The task-stage row identifies the task and the stage on which the work ran.
History reads resolve the stage key from Stage and the funnel from the task's
primary funnel relation. When one event causes another, a relation between
the two task-stage rows records their roles. The `work-request` variant links
a reply to the request that initiated it.

RBAC links Subjects to events as actors, assignees or customers. Social links
the incoming Message and the reply Action to the event. The API assembles
these links when it reads history. It writes the event and its links in one
transaction. `externalCause` holds the reference supplied by an external
system when that system initiated the event.

A customer message and its pending work share the same history row. The
first enqueue sets `queuedAt`. Deferring work moves a pending row to the back
of the queue. Acknowledgement clears `pending` and keeps `queuedAt` so a
retried enqueue cannot reopen completed work.
