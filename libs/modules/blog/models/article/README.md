# Blog Article Model

## Purpose

Articles are the primary content entries in the blog, storing localized text and metadata for rendering lists and detail pages.

## Fields

- `id`: unique identifier (UUID).
- `className`: optional CSS class name.
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.
- `title`: localized title.
- `subtitle`: localized subtitle.
- `description`: localized rich description.

## Variants

- `card`: module/guide card with exact saved media. `layout="guide"` selects the `guide-cover` association and falls back to the default cover. Links retain the current language.
- `default`: article card with localized rich subtitle, ordered media, linked categories, creation date and an optional author JSX slot. One stretched link covers the card; category and rich-text links keep their own destinations.
- `overview-default` shows linked categories, the title and the subtitle. Cover images span the article column below the subtitle. The optional author byline and creation date follow the article content and precede comments. The table of contents stays visible beside the article on desktop and appears above the text on small screens. Its links move keyboard focus to public H2–H5 headings. It includes headings from `default` Article→Widget associations and excludes protected content.
- `overview-with-private-content-default`: a public introduction followed by private files and text. Manage the continuation in My publications. Administrators can edit individual placements, Widgets, Files and role grants in their ordinary tables. Categories group Articles for discovery. They confer no access.
- `private-content-default`: presentation for guest, locked, expired, checking, error and granted states; children mount only for granted access.
- `loading`: one article skeleton; collection Widgets compose the grid.
- `find`: data-fetch wrapper for querying articles.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing an article.
- `admin-table`: admin table listing articles.
- `admin-table-row`: admin row showing article fields.

## Social profiles

The Social-owned
[profiles-to-blog-module-articles](../../../social/relations/profiles-to-blog-module-articles/README.md)
relation connects an article to one or more profiles. Social profile admin forms
own management of these links; Blog article forms own article editing and do not
import Social. Admin-v2 relation rows can open the linked article editor.

Profile lists render the existing article `default` card through the profile's
`articles-default` variant. Reading links and articles uses existing RBAC
permissions. Deleting a link preserves the article and profile.

## Record metadata and publication

`metadata` is a general JSONB object, default `{}`, with a limit of 64 KiB
and ten levels of nesting. Both admin forms provide a JSON editor. Arbitrary
JSON sections are public model data and must contain only public information.
Prices, permissions, relations and publication state retain their own fields.

[Host Page](../../../host/models/page/README.md#seo-operations) owns SEO settings.
The linked Metadata template can use `[blog.articles.title]` and `[blog.articles.subtitle]` to
read the Article's localized content fields. Existing arbitrary JSON sections
are preserved. SEO masks for `metadata.seo` and `metadata.seoDisplay` are
reserved for Host Page.

Updates send the entire preserved object plus `_expectedMetadata` containing the previous
object. The API performs an atomic compare-and-update and returns 409 if another
editor changed it. Reload before retrying. API/SDK/MCP callers should read the
current object, merge their intended section and supply `_expectedMetadata`.
Updates without this guard retain the ordinary full-field replacement behavior.

The `hidden` variant makes a primary public route return 404 and removes the
record from public lists/counts and sitemap. Admin access remains subject to
RBAC. Changing presentation variants does not rename saved values.

Host supplies author presentation through Blog Widget `renderAuthor` slots after
Article loading. Cards and detail receive the rendered `author` node. The
callback stays in the composing runtime; Blog does not import Social or resolve
profiles. `TRenderAuthor` and `IAuthorSlotProps` are exported by the public
Article frontend entrypoint. An article without linked authors has no invented
byline. Category labels use the current Category records linked through
`categories-to-articles`, preserving relation order.

The overview keeps SDK selection and relation readers in its server-compatible
`Component.tsx`. Its `ClientComponent.tsx` receives explicit display strings and
rendered nodes for media, body, author and ordered content. `authorCard`,
`navigation` and `commentsContent` are JSX slots for higher consumers. The contents observer
watches the public description and public widgets. Protected child widgets retain their
existing access and cache owner. No reading-time value is invented: Article
has no reading-time field.

The comments slot carries a supplied Social composition; Blog does not own a
comment model or invent persisted discussions. An absent slot stays empty.

The author workspace creates a `hidden` draft. On publication its variant is
`default` or `publication-with-private-content`. The subtitle summarizes the
article. The description introduces it to all readers, including guests
on a paid article. Each body block is a Website Builder Widget with an
ordered `articles-to-website-builder-module-widgets` placement.

The server renders the guest-readable prefix. The browser requests the
remaining placements, widgets and media by ID in the current session.
A denied placement displays an access prompt in its original position.
The placement variant records the author's selection. Exact GET Permissions
control access to the placement, Widget, nested records, files and bytes.
See the [author SDK](../../../rbac/models/subject/README.md#author-sdk).

### Author access to article widgets

The My publications editor checks the registered Subject, the active profile
and both article links. The Subject owns the article through a `publication` link.
The profile is the sole author. Every managed block needs a
`publication-owner` link from that profile to the Website Builder Widget in
`profiles-to-website-builder-module-widgets`. The placement must point to the
article being edited. Authors can edit the Widget itself while it has a single placement.
Files use the Subject’s `publication-owner` file link. The direct reader routes
use exact GET Permissions and the assigned personal and product roles.

Run the [record permission migration](../../../rbac/models/permission/README.md)
before opening the editor on an upgraded installation. In `apps/api`, run
`bun src/db/record-permissions.ts` to preview the changes. The report lists
`widgetOwners.assigned` and the placement IDs and reasons in
`widgetOwners.details`. The migration verifies the original article links,
a single private placement, and matching creation times for the Widget,
placement and the author's two exact GET grants. It keeps existing assignments
and skips archived links.

Review each unresolved placement against its article, Widget and author
profile in Admin. Grants issued in a later access migration require this
review too. Once you have confirmed ownership, assign the profile to the
Widget with variant `publication-owner`. Resolve conflicting assignments
and check shared placements before editing the Widget. Run
`bun src/db/record-permissions.ts --apply` to save the verified links,
then run the preview again to check the remaining cases.
