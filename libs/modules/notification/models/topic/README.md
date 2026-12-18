# Notification Topic Model

## Purpose

Topics group notifications and define delivery types.

`topic.createForDelivery` saves a Notification, its Topic and Template links,
and the Broadcast job in the caller's transaction. Producers can supply an
event key to reuse the delivery for that topic, template, variant and
recipient. A different payload under the same key returns a conflict. The
pending notification worker sends the committed job.

For a storefront chat reply, `topic.queueConversationReply` uses the Social
message ID to queue its text, buttons and files for the verified destination.
The first delivery runs after the message and its notification links commit.
The pending notification worker retries interrupted deliveries.

For chat participants, RBAC checks who can receive the message. An authenticated
browser shows a notice linking to the thread. When no browser accepts the
notice, RBAC queues an email using the `information` topic and the
`chat-message-email` template if the participant has a login email and the
installation has configured email delivery. The email contains only the thread
link. When email is unavailable, the in-app notice waits for the recipient to
connect. RBAC checks the original thread, the recipient’s current access and
whether the message is still unread before showing it. A notice leaves the
message unread until the participant views it.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `title`: topic title.
- `type`: topic type (default: `info`).
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Variants

- `default`: placeholder topic view.
- `find`: data-fetch wrapper for querying topics.
- `admin-form`: admin create/edit form for topic fields.
- `admin-select-input`: admin select input for choosing a topic.
- `admin-table`: admin table listing topics.
- `admin-table-row`: admin row showing topic fields.

## Bounded delivery

`topic.sendBounded` creates or resumes a notification, ensures its Topic and
Template links exist, and delegates provider delivery to Notification. A failed
link prevents the provider call and leaves the notification retryable. Retries
share a stable ID and a three-attempt budget. A confirmed rejection allows
another attempt or channel fallback. If the provider may have accepted the send
and no receipt was saved, the notification stays in `requires_reconciliation`.
That status and `sent` both stop further delivery through either channel. The
caller retains its Broadcast lease throughout the operation.

Topic owns association orchestration. Notification owns its record updates,
provider limits and delivery. Templates store content; Host components render it.
