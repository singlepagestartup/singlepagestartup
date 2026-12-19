# RBAC Action Model

## Purpose

Actions store time-bound authorizations, subject events and internal operation state.

Typical RBAC usages:

- temporary authentication actions (password reset, OAuth state/exchange),
- subject-scoped system events that must expire or be consumed once.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `expiresAt`: expiration timestamp. Ordinary actions default to six hours. Active internal operations use `null`.
- `payload`: JSON payload for the action (typed by `payload.type`).
- `consumedAt`: single-use mark. A column rather than a payload key, so a conditional update can claim the row in one write.

## Consume API

- `POST /rbac/actions/{id}/consume`: claim a row in a single conditional write. The body carries the patch and the predicate, for example `{"data":{"consumedAt":"…"},"filters":{"and":[{"column":"consumedAt","method":"isNull"}]}}`. The row is updated only while it still matches, so a caller that must act once cannot be raced into acting twice. It answers `data: null` when nothing matched, which is the caller's signal that the row was already consumed.
- The route is reached with `X-RBAC-SECRET-KEY`, like every other action call, and is not on the no-auth allow-list.

Common payload types in authentication flows:

- `password-registration-code` reserves a send before email delivery. The
  server hashes the code with the stored Action ID and verification context.
  The first matching attempt removes both verification hashes. The resend
  key remains until the expired row is cleaned up.
- `email-change-code` confirms the current or replacement address.
  `email-change-current-verified` permits a single address change or Google
  link for the same owner. Neither operation creates a session on its own.
- `oauth-state`: provider/start-flow state before callback.
- `oauth-exchange`: one-time exchange code mapped to `subjectId` after callback.

## Internal operations

The `operation` variant is reserved for backend services. The owning service defines the payload type, derives a stable UUID from the operation's inputs and decides when to retire the row. `createOperation` reuses a live row with the same UUID and payload type. The ordinary Action API and admin views exclude the reserved variant.

`findOperation` and `findOperations` return active operations and retired operations whose retention period is still open. `findOperations` can match payload keys or restrict results to active operations with `activeOnly`. `updateOperation` changes the payload while the operation is active. The owning service can set a finite expiry in the same write or use `retireOperation` to set the expiry independently. The scheduled Subject check deletes up to 500 expired Actions per run, including retired operations. It skips records locked by another writer. Links in `subjects-to-actions` cascade on deletion. Each operation owner must define when to assign a finite deadline, including how to handle abandoned requests. OAuth requires a valid future expiry at the time of the atomic claim.

The Subject installation command reserves one permanent `first-administrator`
operation per database. It records only the operation type. It has no Subject
link or expiry and stays in the database even after account deletion. Exclude
this marker from portable seed data and preserve it in backups.

## Variants

- `default`: placeholder action view.
- `find`: data-fetch wrapper for querying actions.
- `admin-form`: admin create/edit form for action payload and expiry.
- `admin-select-input`: admin select input for choosing an action.
- `admin-table`: admin table listing actions.
- `admin-table-row`: admin row showing action fields.
