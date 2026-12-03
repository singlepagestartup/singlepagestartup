# Execution task stages

An Execution can link to several stable CRM task stages. The work service uses
the `stage` variant and reuses an existing link when the same command is
repeated. Its originating link also records the CRM history event that started
the work. The event identifies the step on retry, even after other stages are
linked. The originating task’s funnel identifies the Store.
