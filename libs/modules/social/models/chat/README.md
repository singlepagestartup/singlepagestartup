# Social Chat Model

## Purpose

Chats group messages and threads for social conversations.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `className`: optional CSS class name.
- `variant`: display variant.
- `title`: chat title.
- `description`: chat description.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.
- `sourceSystemId`: external source id.

Telegram chats have a partial unique natural key on `sourceSystemId` when
`variant = telegram`, preventing two internal chats from representing the same
Telegram chat.

## Chat settings

The Social Chat settings dialog groups the title, description, cover, threads and participants. Chat covers use the `cover` variant of `chats-to-file-storage-module-files`. The profile-scoped detail returns the current `coverFileId`. Members read its bytes through the authenticated chat cover endpoint.

## Removing chats and placements

Deleting a chat in Admin moves only the chat to the trash. History and
attachment requests through that chat stop working until it is restored.
Deleting a placement alone leaves the linked message, thread or action intact.

The Subject command checks ownership and membership before deleting a chat.
It archives the chat, threads, messages, actions, covers, attached files and
the placements connecting them. All variants participate. Another chat can
lose access to a shared message or file until the owner restores the branch.
That chat, its own placements, profiles, authorship and receipts keep their state.
References to catalog products, CRM stages and Knowledge sources are outside
the configured branch.

Restoring the chat restores the records moved by that operation. If a child
service refuses removal, the whole transaction rolls back. Permanently
removing a chat does not purge messages, threads, actions or files.

## Variants

- `default`: placeholder chat view.
- `find`: data-fetch wrapper for querying chats.
- `admin-form`: admin create/edit form for chat fields.
- `admin-select-input`: admin select input for choosing a chat.
- `admin-table`: admin table listing chats.
- `admin-table-row`: admin row showing chat fields.
