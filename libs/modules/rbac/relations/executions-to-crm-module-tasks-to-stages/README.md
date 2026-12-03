# Execution task stages

Each link points to one CRM task-stage record. The work service records the
stable stage where work began with the `origin-stage` variant and its
triggering history record with `event` in the same transaction. An execution
can link to additional stages with `stage`. Retrying the work reuses its
origin and event. The originating task’s funnel identifies the Store.
