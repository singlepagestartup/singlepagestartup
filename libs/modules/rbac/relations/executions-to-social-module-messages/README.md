# Execution messages

The relation links an RBAC Execution to a Social Message. The `input` variant
marks a message used as input. The `output` variant marks a message produced by
the execution. When a stage decision evaluates a generated reply, `input` identifies that reply and `origin-input` identifies the message that started the work. The same message can be an output of one execution and an input
to another. Repeating the same link operation returns the existing record.

Operators with a granted permission can read these links through
the standard collection and detail routes at `GET /api/rbac/executions-to-social-module-messages`. The SDK hydrates authorized relation records containing message IDs and variants. Social owns the message content.
