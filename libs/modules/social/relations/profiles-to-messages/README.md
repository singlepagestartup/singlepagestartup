# Social Profiles to Messages Relation

## Purpose

The `default` relation identifies the author of a message. The `read` relation
records when a Profile viewed or processed that message. Each Profile can have
one read receipt per Message. `createdAt` on a receipt is the time of its
first recorded read. Web clients record a read from the visible message row.
Agents record a read as part of their successful processing transaction.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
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
