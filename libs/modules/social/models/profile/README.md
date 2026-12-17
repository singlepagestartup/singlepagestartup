# Social Profile Model

## Purpose

Profiles store localized user-facing information for social features.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `className`: optional CSS class name.
- `variant`: display variant.
- `title`: localized title.
- `subtitle`: localized subtitle.
- `description`: localized description.
- `allowedMcpServerIds`: stable identifiers of MCP servers the profile may
  use. The field is an empty list by default, so MCP access is opt-in.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## MCP Servers

Enable servers independently in the profile's MCP tools editor.

- `singlepagestartup` connects to the configured local SinglePageStartup MCP service.
- `exa` searches public web pages and returns sources during assigned work.
  Exa receives search terms. The profile does not need an API key.

The admin form marks unknown identifiers as unavailable.

## Variants

- `id-settings-ai-chat`: personal Profile editor receiving an avatar slot and save callback from RBAC Subject.

- `byline`: Studio avatar/name presentation using the stored localized title and current avatar. The larger size includes the stored subtitle. Missing media shows initials derived from the stored title or slug.

## Avatar updates

The profile editor selects the `avatar` link. Profiles that have never used
this operation can still display their first ordered legacy attachment. A
replacement archives the previous avatar as `avatar-history` and keeps its
file available. An own-profile reset clears the current avatar. An assistant
reset selects the configured default File. Other file relationships keep
their variants and order.

The RBAC avatar endpoints use the same Profile lock to publish both kinds of
update after any upload finishes. A reset that commits during an upload
supersedes the pending upload. The response includes a `version`, which a
caller can pass as `expectedVersion` on its next edit. The SDK supplies a
`requestId` for retries. The request keeps the version that it accepted until
the corresponding RBAC Action expires.

- `default`: profile card with title.
- `overview-default`: profile hero section with description and widgets.
- `articles-default`: responsive grid of linked Blog article cards, ordered by the relation's `orderIndex` ascending.
- `button-default`: compact button for profile.
- `thread-list-sidebar-ai-chat`: collapsible Documents navigation with Thread links, a document count and the selected item. It starts expanded and supports pointer and keyboard toggling.

Documents and topic rows use Social Thread `list-item-sidebar-ai-chat`.

- `find`: data-fetch wrapper for querying profiles.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing a profile.
- `admin-table`: admin table listing profiles.
- `admin-table-row`: admin row showing profile fields.

The public `BylineSkeleton` presentation renders one pending avatar/name entity
for both byline sizes. The byline reader, author association reader and Host
author lookup use this same skeleton; it owns no SDK or Provider.

## Blog articles

[profiles-to-blog-module-articles](../../relations/profiles-to-blog-module-articles/README.md)
links profiles to articles. Both admin generations expose an Articles relation
section for attaching, editing and removing links. The separate
`articles-default` frontend variant leaves `overview-default` and persisted
profile types unchanged.

```tsx
<Profile isServer={true} variant="articles-default" data={profile} language="ru" />
```

The caller needs RBAC access to the relation and linked Blog articles.

## SEO metadata and publication

`metadata` is a JSONB object, default `{}`. Its optional `seo` section contains
localized `title`, `description` and `keywords`; other named JSON sections are
preserved. Example:

```json
{ "seo": { "title": { "ru": "Заголовок" }, "keywords": { "ru": ["тема", "категория"] } }, "campaign": { "name": "spring" } }
```

Known SEO fields are validated; the full object is limited to 64 KiB and ten
levels of nesting. Arbitrary JSON sections are public model data: do not store
secrets here. Prices, permissions, relations and publication state retain their
own fields. Host masks may read only the allowlisted SEO paths. A missing locale
does not fall back to another language.

Both admin forms provide localized fields and an advanced JSON editor. Updates
send the entire preserved object plus `_expectedMetadata` containing the previous
object. The API performs an atomic compare-and-update and returns 409 if another
editor changed it. Reload before retrying. API/SDK/MCP callers should read the
current object, merge their intended section and supply `_expectedMetadata`;
updates without this guard retain the ordinary full-field replacement behavior.

Profile variants select presentation components. Ordinary Profile CRUD uses
the shared model contract and filters; Host Page variants own public URL
availability and sitemap inclusion. Administrative access remains subject to RBAC.

## Public authors

`authorFind`, `authorFindCount` and `authorFindById` are separate service and
SDK methods. The controller exposes them as `GET /api/social/profiles/authors`,
`GET /api/social/profiles/authors/count` and `GET /api/social/profiles/authors/:id`,
with matching HEAD routes.

`authorFind` accepts an `after` UUID to continue in ascending Profile ID order.
The Markdown author directory and site search read the public Author DTO.
Markdown author pages include linked work only when its placement and detail
record can also be read as a guest.

Profile inherits `find`, `count` and `findById` from CRUDService without overriding
them. Standard list/detail reads return the Profile model and count returns the
ordinary model count. Linked `articles` and `products` belong only to the Author
detail DTO.

Author discovery currently includes default or Telegram Profiles linked to an existing Article or Product. This discovery does not grant access to the ordinary Profile detail route. Public URLs use the Profile UUID; the DTO omits private slugs, Subject/Identity identifiers, administrative fields and AI workspace configuration. Article and Product references contain only their public summary fields.

The `author-card-default` and `author-byline-default` variants use the Author
summary. `author-overview-default` reads the Author detail through
`authorFindById`. It renders the projected avatar and uses the returned Article
and Product IDs to load their public cards in association order. Already loaded
results use props mode. Host uses the same public reader for indexable Pages
with a `[social.profiles.id]` segment. Own-account and private Chat reads use
their Subject or Chat scope, including historical sender and actor avatars.

Standard Profile reads use the normal RBAC Permissions policy. A public exact
`GET /api/social/profiles/<UUID>` Permission can open one Profile while the
collection, count and other IDs remain protected. There is no second
administrative Profile guard. CRUD returns the model through the shared
`outputSchema` mechanism; the Profile configuration currently declares no
additional output schema. A link to an Article or Product does not create this
exact Permission. Profile publication consent and sitemap enumeration of exact
public Permissions remain separate follow-up work.

Author summaries expose only `metadata.seo` from the JSON field. Content,
association and avatar variants retain their normal presentation meaning.
Public author DTOs expose a selected image attachment and UUID-based references;
CRUD responses keep the ordinary Profile shape.
