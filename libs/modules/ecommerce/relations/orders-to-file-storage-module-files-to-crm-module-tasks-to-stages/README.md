# orders-to-file-storage-module-files-to-crm-module-tasks-to-stages

This relation links a CRM history event to an attachment on its task’s order. The attachment supplies the order and File Storage file IDs when a client reads the history.

| Event variant  | Attachment                              |
| -------------- | --------------------------------------- |
| `model-result` | Preview the executor published          |
| `delivery`     | Original file delivered to the customer |
| `file-access`  | Original file the customer can access   |

A carrier’s delivery reference stays in the event evidence. A carrier can supply its own reference without creating an order attachment.
