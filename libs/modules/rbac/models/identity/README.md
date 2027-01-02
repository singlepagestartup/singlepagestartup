# RBAC Identity Model

## Purpose

Identities store authentication credentials, external account identifiers and provider credentials for agent execution.

## Fields

- `id`: unique identifier (UUID).
- `usage` distinguishes inbound authentication from outbound provider access.
- `password` holds a bcrypt hash for email/password sign-in or the reusable API key for an `outbound_api` Identity.
- `salt`: password salt.
- `account`: external provider account identifier (used for OAuth providers, e.g. Google `sub`).
- `email`: email address.
- `emailVerifiedAt` records when the current address was confirmed.
  For a new verified password Identity it equals `createdAt`. Registration
  verifies a code. When administrator setup creates a password
  Identity, the installer vouches for the address without a mailbox check.
  Reusing a password Identity requires an already verified address, a
  password and salt. The installer preserves these and the verification date.
  A null value means the evidence is unknown. Existing users keep their sign-in
  methods. Changing or resetting a password leaves this field unchanged.
- `provider`: auth provider (`email_and_password`, `oauth_google`, `ethereum_virtual_machine`, etc.).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `code` holds password reset data. Registration challenges belong to RBAC Action.

## Natural keys

- `telegram` and `oauth_google`: exact non-null `account` per provider.
- `ethereum_virtual_machine`: case-insensitive non-null `account`.
- `email_and_password`: case-insensitive non-null `email`.

These are partial unique indexes, so authentication providers keep their own
identifier semantics and incomplete rows are not incorrectly grouped together.
The plain `email` provider is a checkout/contact identity rather than a
verified authentication credential, so the same address may belong to
different subjects and authentication methods.

## Variants

- `default`: renders the identity email for email/password provider.
- `create-by-email`: create identity by email form.
- `form-field-default`: writes identity data into a form field.
- `find`: data-fetch wrapper for querying identities.
- `admin-form`: admin create/edit form for identity fields.
- `admin-select-input`: admin select input for choosing an identity.
- `admin-table`: admin table listing identities.
- `admin-table-row`: admin row showing identity fields.

## Credential changes

Use the [Subject registration operations](../subject/README.md#password-registration-and-existing-installations)
to create a password. Generic writes cannot set credential or verification
fields. Verification of a replacement address writes the address and timestamp
together. The Identity service checks the current binding under a row lock
before it updates or clears the verification timestamp. A generic change to the
address, provider or external account clears the timestamp in the same
transaction.
An inbound Google Identity uses the provider account ID for sign-in. A fresh
Google response can establish address ownership with `email_verified: true`
for Gmail or a hosted domain with `hd`. Other addresses require a mailbox
code for linking.

`changePassword` reads and updates through the effective Identity service,
validates the current password against its bcrypt hash, and stores only the new
hash. It does not call its own HTTP API. The Subject-owned endpoint checks both
the requesting user and Identity relation before invoking this method.

The generic `/:id/change-password` endpoint explicitly publishes
`rbac.identities` and the Identity detail topic, so removing internal HTTP calls
does not remove realtime invalidation. HTTP responses apply the Identity output
schema at the boundary.

## Provider credentials

An administrator can set, replace or revoke a provider key on an agent Subject. A store owner can manage keys for the store’s agents. Each agent has its own outbound Identity, even when an operator enters the same key value for two agents. When an authorized owner or administrator opens one agent’s settings, PostgreSQL returns a mask with the first and last two characters of an active key of at least 16 characters. Shorter keys stay fully hidden. Lists, revoked connections and MCP results omit the mask. Only an authorized provider call reads the full key. Someone who can read the Identity
table or a full database backup can read the provider key.

The generic repository projects Identity rows to public fields for every caller.
HTTP, SDK and MCP responses omit `password`, `salt`, `code` and `emailVerifiedAt`, including for
operators. Generic filters and sorting use the same public field list. Keep
credential values out of Action payloads, logs, model prompts and error messages.
The Identity repository disables both JSON dump and seed.
