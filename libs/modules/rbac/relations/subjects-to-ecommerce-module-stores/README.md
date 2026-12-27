# Subject–Store ownership

Each active `owner` can manage the Store and its accounts, catalogue,
staff, funnels and task discussions. The Subject checks the caller and the
stored link from the Store to the requested record. The creator has the
same access as any other owner. Removing the last matching link ends this
Subject's management access. A Store without owners retains its data.
Assigning a new owner restores management without issuing roles or grants.

Creating a Store through the seller operation connects the authenticated
caller. Request data cannot choose the owner. A charge against one of
several owners requires an explicit payer. Project administrators retain
their administrative API.

The relation contains `subjectId` and `ecommerceModuleStoreId`, plus the standard
relation ID, timestamps and presentation fields. Its API, client/server SDKs,
`find` renderer and admin forms follow the neighboring RBAC relation contracts.
Ownership records are installation data and have repository dump/seed disabled.

The admin form writes this relation through its own SDK. The API checks the
caller’s permission for the requested method and relation route.

An ordinary seller cannot transfer a Store by changing the Subject or Store end.
The `default` and `hidden` variants remain presentation associations and grant no
new catalogue ownership.

Creating an offer for another seller’s Product does not transfer Product
ownership. The [Subject seller API](../../models/subject/README.md) checks the
Store grant independently of the Product grant and writes the complete offer
graph in one transaction.

`crm-manager` grants access to the selected Store’s CRM workspace. A
`crm-manager-finance` grant includes permission to read task costs. `owner`
includes both permissions. Use `crm-worker` or `crm-agent` to make a Subject
available for stage assignment. Those grants alone provide no CRM workspace
access. The existing catalogue ownership controls still apply to relation writes.

The same assistant can serve several stores. Each `assistant` grant links its customer through
`subjects-to-ecommerce-module-stores-to-subjects`. The service's internal
`findWithCustomers` read resolves the customer for task assignment and store
employee access checks. The relation CRUD API returns the persisted grant.
