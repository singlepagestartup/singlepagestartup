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

For outbound credentials, `provider-connection` links the technical Subject and Identity and stores the credential version. A separate `provider-owner` row links the owning Subject to that Identity. The connection’s Store is recorded in `subjects-to-identities-to-ecommerce-module-stores`. A `provider-assignment` grants a capability and rate card to a store assistant. A `provider-default` supplies the store fallback. Ordinary identity reads and mutations exclude the provider variants.

Admin v2 shows sign-in and outbound provider associations together in **Identities** on a Subject and **Subjects** on an Identity. Each Subject sees its own relation rows, including its `provider-owner` links. The list shows the stored variant and the linked IDs. Admins can add, edit and delete sign-in relations with the existing CRUD permissions. From either linked record, Add fills in that record and lets the admin choose the other endpoint.

A Store owner can rotate or revoke their connections and edit or remove their provider assignments and defaults. Revoking a connection disables future use and keeps the relation. In Admin V2, an administrator with permission to delete the provider relation can select its row from either endpoint and delete it by ID, including after revocation. Deleting the relation preserves the linked Subject and Identity. If a connection still has provider assignments or defaults, remove those links first. A pending funded execution that needs the connection must settle or release its reservation before deletion. The Subject and Identity drawers are available for each association. The outbound Identity drawer shows the linked record ID and relations.

## Variants

- `default`: renders the related identity using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
