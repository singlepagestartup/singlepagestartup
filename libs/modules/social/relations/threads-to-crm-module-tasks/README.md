# Thread tasks

A task can have several discussions. Each thread belongs to at most one task at a time. Chat placement comes from `chats-to-threads`.

The order binds the thread to the CRM task when the discussion opens.
Subsequent messages follow that binding to the task's primary funnel and
current stage. A channel without public topics can use a default Social
thread. Keep private order support separate from the employee's work history.

The unique index on active `threadId` rows rejects competing bindings.
During an upgrade, the relation migrator copies the old chat assignments
before dropping the chat-to-task table. It uses legacy keys only to locate
the original topic during the copy. A missing placement or conflicting
assignment aborts the transaction. Resolve the legacy records before retrying.
Existing training assignments remain available for historical lookups.
New private messages between an owner and an employee do not create a task.
