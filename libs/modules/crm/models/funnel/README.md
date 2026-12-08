# Funnel

The store funnel configuration applies to new and open tasks as soon as it is saved.

The server derives each slug from the funnel name when it creates the funnel or
backfills an existing funnel. The slug stays stable after a rename and is
unique within the store. The store CRM reserves `new` for creating a funnel.

## Linear stages in the store editor

The editor saves stages in their displayed order. When a stage has a
completion condition and an assigned AI employee, a new message can trigger
a check against the conversation. A positive decision advances the task.
Staff can also complete an ordinary stage manually. Completing the last
active stage closes the task as completed.

A stage can wait for a customer's acceptance of the result, confirmation of
delivery or an event from a connected module. That module validates the
event and CRM advances the task. An expired reply deadline closes the task
without a result.

See the [CRM workflow contract](../../README.md#store-workflows).
