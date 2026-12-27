# Social Profiles to Chats Relation

## Purpose

Each row records membership of one profile in one chat. Its creation time
marks when that profile joined.

## Invitations and message history

In an ordinary chat, the owner can share earlier messages and attachments
when inviting a profile or agent. The Subject SDK operation
`socialModuleChatFindByIdProfileCreate` accepts `data.history` with the value
`"future"` (the default) or `"all"`. Repeating an invitation leaves existing
access unchanged.

For an `invited` membership, the server compares the creation time of the
Chat-to-Message row with the invitation time. The message's display date and
the upload date of a later attachment do not change who can read it. For
`"all"`, the invitee's personal role also receives an exact GET permission
on `/api/social/profiles-to-chats/{membershipId}`. Revoking that grant hides
earlier messages on the next read. Leaving revokes the grant and marks the
membership as deleted. Only one active membership may exist for a profile
and chat. Rejoining creates a fresh ID and starts a new history window.

Current `default` memberships keep the existing history. Order support,
task, employee, AI and Telegram chats keep their own access rules. Existing
public file URLs remain public. Private group attachments require a current
membership and access to their message on every request.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `profileId`: linked profile ID.
- `chatId`: linked chat ID.

## Variants

- `invited`: a profile invited to an ordinary chat.
- `default`: renders the related chat using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
