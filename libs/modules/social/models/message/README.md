# Social Message Model

## Purpose

Messages store social chat content and interaction data.

## Group attachments

In an ordinary `default` Chat, the scoped message create and edit operations
store new multipart files privately. Each Message-to-File relation uses
`variant: "chat-attachment"`. Readers receive `privateAttachments` entries
with `id`, `name`, `mimeType` and `source: "chat"`. The timeline and attachment
index omit storage paths and checksums. The author can append a new upload
while still a member. Group recordings stay in private storage and skip
automatic external transcription.

Existing public links remain public. The dedicated AI and Telegram flows
retain their delivery rules. A project that adds a Chat variant must define
where it stores attachments and who can read them. The default policy rejects
an unknown Chat variant before writing a file.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `className`: optional CSS class name.
- `variant`: display variant.
- `title`: message title.
- `subtitle`: message subtitle.
- `description`: message body text.
- `sourceSystemId`: external source id.
- `interaction`: interaction payload (JSON).
- `metadata`: opaque JSON extension point for module-owned request, processing,
  and audit contracts. Social persists this field but does not interpret RBAC,
  OpenRouter, Knowledge, or agent-specific keys. Internal messages use the
  shared `systemMessage` envelope with `excludeFromOpenRouter: true` when they
  must remain visible in chat but must not enter generation triggers or context.

## Variants

The scoped RBAC chat reader returns `IChatMessage` with optional
`authorProfileIds` and ordered `attachments`. These fields describe related
records after Chat access checks; they are not stored in the Message table.
The message list renders that payload without querying global author or File lists.

- `default`: card-like message view.
- `find`: data-fetch wrapper for querying messages.
- `admin-form`: admin create/edit form for message fields.
- `admin-select-input`: admin select input for choosing a message.
- `admin-table`: admin table listing messages.
- `admin-table-row`: admin row showing message fields.
