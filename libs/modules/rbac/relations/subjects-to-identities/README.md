# RBAC Subjects to Identities Relation

## Purpose

Links subjects to sign-in identities and to credentials used for outbound provider requests.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `subjectId`: linked subject ID.
- `identityId`: linked identity ID.

Each authentication identity resolves to at most one subject. A subject can own identities for several providers.

An agent Subject has one current `provider-connection` to an outbound Identity. The row records its credential version, active status, display label, provider account and optional model rates. Provider calls resolve the connection by the executing Subject. The Store owner or an RBAC administrator manages each employee’s connection. An RBAC administrator can also manage a standalone agent’s connection.

Revocation disables the current connection. If the agent later connects another Identity, the earlier link becomes `provider-connection-history`. Executions and billing transactions continue to reference the original relation ID. The database enforces one Subject per Identity and one current provider connection per Subject.

Sign-in routes read and write inbound relations. Admin V2 lists the relation ID, variant and both endpoints for sign-in and outbound associations. Historical provider links and links referenced by executions or transactions are retained. The Subject provider settings handle credential changes.

The standard CRUD API lists visible association metadata and hydrates each association by ID using its record permission. The detail response contains the association fields listed above. Provider credentials and provider account settings remain in the scoped Subject provider settings operation. Internal login readers select inbound associations. The collection and count exclude provider connections the caller cannot read.

## Variants

- `default`: renders the related identity using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
