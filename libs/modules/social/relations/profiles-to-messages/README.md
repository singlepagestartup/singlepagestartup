# Social Profiles to Messages Relation

## Purpose

The `default` relation identifies the author of a message. The `read` relation
records when a Profile viewed or processed that message. Each Profile can have
one active read receipt per Message. Its `createdAt` records the first read.
Repeated reads keep the same receipt. If an archived system receipt exists,
the next read creates a new active receipt. Only the chat read operation
can record a read. Standard CRUD cannot change a receipt, including through
restore or permanent deletion.
Web clients record a read from the visible message row.
Agents record a read as part of their successful processing transaction.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `deletedAt`: time of deletion, or `null` for an active link.
- `variant`: relationship to the message.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `profileId`: linked profile ID.
- `messageId`: linked message ID.
- `isRead`: true exactly when `variant` is `read`.

## Frontend variants

- `default`: renders the related message using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
