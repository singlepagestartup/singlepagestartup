# Shared frontend component readers

Variants select presentation components. Shared entrypoints and readers do not
discard records because their saved variant is hidden, and the hidden view is
invoked through the same registry as any other view. Authorization belongs to
the API, independently of presentation.

Model, relation and admin readers forward ordinary SDK filters unchanged. A
caller that needs a subset supplies it explicitly, for example:

```tsx
apiProps={{
  params: {
    filters: {
      and: [{ column: "variant", method: "ne", value: "hidden" }],
    },
  },
}}
```

The selected collection and its count use the same filters. Reader helpers
leave the saved variant unchanged.

The default model and collection readers use their SDK and Provider unless the
caller explicitly selects `dataSource="props"`.

That mode renders the current `data` from an owning parent SDK reader. The parent
keeps the React Query query, authorization scope, subscriptions, loading/error
state and mutation/realtime reconciliation. It passes a loaded record to a
model view, or loaded `data` to a collection view. Updating those props renders
the new result without a second request, Provider or constant query function.
SDK bindings and reader implementation props do not reach the record view.

Use this mode to compose a scoped parent query through another model's public
variant. It does not grant access to the general model endpoint and is not a
source of hardcoded production records. A snapshot without a live SDK owner
cannot provide refresh or realtime behavior.

`Skeleton={<Skeleton />}` supplies the same React node to the shared server
Suspense boundary and the client reader's pending state. Specialized readers
keep the appropriate local loading view for their additional SDK operation.
Subject variants also pass that node as `skeleton` for JWT/session loading.

## Deleted records in Admin V2

The API excludes records with `deletedAt` from ordinary reads and counts.
Host supplies the signed-in subject and permission checks to the shared table.
With grants to list and count deleted records, the operator can select
**Deleted**. The table keeps the search and parent filters, clears the page
and selection, and reads the list, count and details through the SDK’s `/trash` routes.
Leaving this mode or changing accounts disposes of the scoped queries.

Deleted rows have a read-only card. The table checks restore and permanent
removal separately for each record. Confirmation sends the displayed deletion
timestamp so an old dialog cannot remove a newer version. Permanent removal
affects only the current installation.
