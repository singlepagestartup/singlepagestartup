# Profiles to Blog module articles

Links `social/profile` records to `blog/article` records. A profile can have
multiple articles, and an article can be linked to multiple profiles.

## Fields

- `id`, `createdAt`, `updatedAt`: relation identity and timestamps.
- `profileId`: required Social profile UUID.
- `blogModuleArticleId`: required Blog article UUID.
- `variant`: display variant, defaulting to `default`.
- `orderIndex`: display order, defaulting to `0`.
- `className`: optional Tailwind classes for the relation wrapper.

Deleting a profile or article removes its relation rows. Deleting a relation
preserves both linked records. The relation adds no single-author constraint.

## API and SDKs

The standard CRUD route is `/api/social/profiles-to-blog-module-articles`.
SDK imports use `@sps/social/relations/profiles-to-blog-module-articles/sdk/client`
or `sdk/server`; schemas and `IModel` come from `sdk/model`.

Reads and writes use the existing RBAC permission resolution. Projects must
grant access to this route and the linked Blog article read routes through
their existing permission management. The relation adds no anonymous-access
exception. Root-role and service-key access follow the existing API rules.

MCP discovers the relation from its model/server SDK entry points. Dump and seed
remain disabled, matching the profile-to-Knowledge relation; their configuration
maps both foreign keys to the corresponding profile and article seed records.

## Frontend variants

- `find`: queries relation rows through the SDK provider.
- `default`: queries the linked article and renders its existing `default` card.
- `author-default`: queries the exact linked Profile and renders its public `byline` variant with the loaded record. This reverse presentation belongs to the Profile–Article association; Blog receives the rendered author through a JSX slot.
- `admin-form`, `admin-select-input`, `admin-table`, `admin-table-row`.
- `admin-v2-form`, `admin-v2-select-input`, `admin-v2-table`, `admin-v2-table-row`.

Both admin generations expose the relation from Social profile forms.
Tables filter by the current profile. Blog article forms do not depend on Social. Forms and tables accept optional
`defaultProfileId` and `defaultBlogModuleArticleId` for create mode; persisted
relation values take precedence when editing. Admin-v2 rows also open editors
for the linked profile and article.

Persisted relation forms and table rows offer deletion with confirmation.
The mutation uses the shared SDK cache updates and WebSocket revalidation.

The profile frontend variant `articles-default` renders these cards in a
responsive grid, ordered by `orderIndex` ascending:

```tsx
import { Component as Profile } from "@sps/social/models/profile/frontend/component";

<Profile isServer={true} variant="articles-default" data={profile} language="ru" />;
```

For a custom layout, query this relation with `variant="find"` and
`apiProps.params.filters.and` filtering `profileId`, then render each row with
`variant="default"`. Pass the language and runtime to each rendered relation.

## Migrations

```bash
npx nx run @sps/social:relations:profiles-to-blog-module-articles:repository-generate
npx nx run @sps/social:relations:profiles-to-blog-module-articles:repository-migrate
```

The profile and article tables must exist before applying this migration. The
API's combined migration target runs Blog before Social. Existing data needs
no backfill; links are created through the admin or SDK.

## Verification

Run the Social tests and the API integration suite from the repository root.

```bash
npx nx run @sps/social:jest:test
npx nx run @sps/social:jest:integration
npx nx run api:jest:integration --runTestsByPath apps/api/specs/integration/social-profile-article.integration.spec.ts
```

The [API tests](../../../../../apps/api/specs/integration/social-profile-article.integration.spec.ts)
use the connected development database. The migration test runs in a temporary
schema inside a transaction. The route tests create their own profiles and
articles, roll back each scenario and check that its records are gone.
